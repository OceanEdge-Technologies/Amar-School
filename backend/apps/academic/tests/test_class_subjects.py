"""Class-subject curriculum links and teacher eligibility (D78 / OCE-148)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework import status

from apps.academic.models import AcademicClass, AcademicYear, ClassSubject, Subject
from apps.academic.tests.conftest import auth_client
from apps.attendance.services import AttendanceService
from apps.common.audit.models import AuditEvent
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution
from apps.timetables.models import TimetableAssignment
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole, UserStatus
from apps.users.services import add_institution_membership


@pytest.fixture
def year(institution_school):
    return AcademicYear.objects.create(
        institution=institution_school,
        name="2026",
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 12, 31),
        is_active=True,
    )


@pytest.fixture
def class_six(institution_school, year):
    with tenant_context(institution_school.id):
        return AcademicClass.objects.create(
            institution=institution_school,
            name="Class 6",
            code="c6",
            academic_year=year,
        )


@pytest.fixture
def class_seven(institution_school, year):
    with tenant_context(institution_school.id):
        return AcademicClass.objects.create(
            institution=institution_school,
            name="Class 7",
            code="c7",
            academic_year=year,
        )


@pytest.fixture
def physics(institution_school):
    with tenant_context(institution_school.id):
        return Subject.objects.create(institution=institution_school, name="Physics", code="PHY")


@pytest.fixture
def head_client(head_teacher, institution_school):
    from rest_framework.test import APIClient

    return auth_client(APIClient(), head_teacher, institution_school)


@pytest.fixture
def teacher_client(teacher, institution_school):
    from rest_framework.test import APIClient

    return auth_client(APIClient(), teacher, institution_school)


@pytest.fixture
def teacher_membership(institution_school, teacher):
    return InstitutionMembership.all_objects.get(user=teacher, institution=institution_school)


@pytest.fixture
def second_teacher(institution_school):
    user = User.objects.create_user(
        phone_number="+8801700000099",
        pin="1357",
        name="Teacher Second",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def second_teacher_membership(institution_school, second_teacher):
    return InstitutionMembership.all_objects.get(
        user=second_teacher, institution=institution_school
    )


@pytest.mark.django_db
class TestClassSubjectAPI:
    def test_class_is_required_to_link_a_subject(self, head_client, class_six, physics):
        response = head_client.post(
            "/api/v1/class-subjects/", data={"subject_id": str(physics.id)}, format="json"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "class_id" in response.json()

    def test_create_with_new_subject_then_reuse_across_classes(
        self, head_client, class_six, class_seven
    ):
        created = head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "name": "Mathematics", "code": "MATH"},
            format="json",
        )
        assert created.status_code == status.HTTP_201_CREATED
        subject_id = created.json()["subject_id"]
        assert created.json()["class_id"] == str(class_six.id)
        assert created.json()["subject_name"] == "Mathematics"

        linked = head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_seven.id), "subject_id": subject_id},
            format="json",
        )
        assert linked.status_code == status.HTTP_201_CREATED
        assert linked.json()["subject_id"] == subject_id
        assert Subject.all_objects.filter(institution_id=class_six.institution_id).count() == 1

    def test_duplicate_link_in_same_class_is_rejected(self, head_client, class_six, physics):
        first = head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "subject_id": str(physics.id)},
            format="json",
        )
        assert first.status_code == status.HTTP_201_CREATED
        second = head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "subject_id": str(physics.id)},
            format="json",
        )
        assert second.status_code == status.HTTP_409_CONFLICT

    def test_multiple_teachers_can_be_assigned(
        self,
        head_client,
        class_six,
        physics,
        teacher_membership,
        second_teacher_membership,
    ):
        link = head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "subject_id": str(physics.id)},
            format="json",
        )
        link_id = link.json()["id"]

        first = head_client.post(
            f"/api/v1/class-subjects/{link_id}/teachers/",
            data={"teacher_membership_id": teacher_membership.id},
            format="json",
        )
        assert first.status_code == status.HTTP_201_CREATED
        assert first.json()["teacher_membership_id"] == teacher_membership.id

        second = head_client.post(
            f"/api/v1/class-subjects/{link_id}/teachers/",
            data={"teacher_membership_id": second_teacher_membership.id},
            format="json",
        )
        assert second.status_code == status.HTTP_201_CREATED

        listed = head_client.get(f"/api/v1/class-subjects/{link_id}/teachers/")
        assert listed.json()["count"] == 2
        detail = head_client.get(f"/api/v1/class-subjects/{link_id}/")
        assert len(detail.json()["teachers"]) == 2

    def test_teacher_can_read_but_not_manage(self, teacher_client, head_client, class_six, physics):
        head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "subject_id": str(physics.id)},
            format="json",
        )
        assert teacher_client.get("/api/v1/class-subjects/").status_code == status.HTTP_200_OK
        blocked = teacher_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "name": "Blocked"},
            format="json",
        )
        assert blocked.status_code == status.HTTP_403_FORBIDDEN

    def test_deactivation_is_blocked_with_affected_timetable_entries(
        self, head_client, class_six, physics, teacher_membership, head_teacher
    ):
        link = head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "subject_id": str(physics.id)},
            format="json",
        ).json()
        head_client.post(
            f"/api/v1/class-subjects/{link['id']}/teachers/",
            data={"teacher_membership_id": teacher_membership.id},
            format="json",
        )
        membership = InstitutionMembership.all_objects.get(
            user=head_teacher, institution_id=class_six.institution_id
        )
        period = AttendanceService.create_period(
            institution=Institution.objects.get(id=class_six.institution_id),
            actor_user=head_teacher,
            actor_membership=membership,
            name="Period 1",
            start_time=datetime.time(8, 0),
            end_time=datetime.time(8, 45),
            period_number=1,
        )
        TimetableAssignment.all_objects.create(
            institution_id=class_six.institution_id,
            academic_year=class_six.academic_year,
            academic_class=class_six,
            subject=physics,
            teacher_membership=teacher_membership,
            period=period,
            weekday=6,
        )

        response = head_client.post(f"/api/v1/class-subjects/{link['id']}/deactivate/")
        assert response.status_code == status.HTTP_409_CONFLICT
        body = response.json()
        assert body["error"]["code"] == "CLASS_SUBJECT_IN_USE"
        assert body["error"]["details"]["affected_entries"][0]["class_name"] == "Class 6"
        assert ClassSubject.all_objects.get(id=link["id"]).is_active is True

        entries = head_client.get(f"/api/v1/class-subjects/{link['id']}/timetable-entries/")
        assert entries.json()["count"] == 1

        # Removal of the teacher is likewise blocked while the slot exists.
        unassign = head_client.delete(
            f"/api/v1/class-subjects/{link['id']}/teachers/{teacher_membership.id}/"
        )
        assert unassign.status_code == status.HTTP_409_CONFLICT
        assert unassign.json()["error"]["code"] == "CLASS_SUBJECT_TEACHER_IN_USE"

    def test_curriculum_and_teacher_audit_events_are_emitted(
        self, head_client, class_six, physics, teacher_membership
    ):
        link = head_client.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "subject_id": str(physics.id)},
            format="json",
        ).json()
        head_client.post(
            f"/api/v1/class-subjects/{link['id']}/teachers/",
            data={"teacher_membership_id": teacher_membership.id},
            format="json",
        )
        head_client.delete(f"/api/v1/class-subjects/{link['id']}/teachers/{teacher_membership.id}/")
        head_client.patch(
            f"/api/v1/class-subjects/{link['id']}/", data={"is_active": False}, format="json"
        )
        head_client.patch(
            f"/api/v1/class-subjects/{link['id']}/", data={"is_active": True}, format="json"
        )

        actions = set(
            AuditEvent.all_objects.filter(
                institution_id=class_six.institution_id,
                action_code__startswith="class_subject",
            ).values_list("action_code", flat=True)
        )
        assert {
            "class_subject.created",
            "class_subject.updated",
            "class_subject.teacher.assigned",
            "class_subject.teacher.unassigned",
        } <= actions

    def test_cross_tenant_access_is_denied(
        self,
        api_client,
        head_teacher,
        institution_school,
        institution_other,
        class_six,
        physics,
    ):
        head = auth_client(api_client, head_teacher, institution_school)
        link = head.post(
            "/api/v1/class-subjects/",
            data={"class_id": str(class_six.id), "subject_id": str(physics.id)},
            format="json",
        ).json()

        # Same token, different tenant header: no membership and no data leak.
        intruder = auth_client(api_client, head_teacher, institution_other)
        response = intruder.get(f"/api/v1/class-subjects/{link['id']}/")
        assert response.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)
