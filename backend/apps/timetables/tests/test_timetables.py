"""Timetable API, conflict, scope and leave-routing tests (OCE-57)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework import status

from apps.academic.models import AcademicClass, ClassSubject, ClassSubjectTeacher
from apps.common.audit.models import AuditEvent
from apps.institutions.context import tenant_context
from apps.leaves.models import LeaveRecipient
from apps.leaves.services import LeaveService
from apps.timetables.models import TimetableAssignment
from apps.users.models import InstitutionMembership


def _payload(year, class_obj, subject, teacher, period, weekday=0):
    return {
        "academic_year_id": str(year.id),
        "class_id": str(class_obj.id),
        "subject_id": str(subject.id),
        "teacher_membership_id": teacher.id,
        "period_id": str(period.id),
        "weekday": weekday,
    }


@pytest.mark.django_db
class TestTimetableManagement:
    def test_head_teacher_creates_assignment(
        self, head_client, academic_year, class_ten, subject_math, teacher_membership, period_one
    ):
        response = head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["teacher_name"] == "Teacher Amina"
        assert TimetableAssignment.all_objects.count() == 1
        assert AuditEvent.all_objects.filter(action_code="timetable.created").exists()

    def test_teacher_cannot_manage(
        self, teacher_client, academic_year, class_ten, subject_math, teacher_membership, period_one
    ):
        response = teacher_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_slot_conflict_rejected(
        self,
        head_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
    ):
        payload = _payload(academic_year, class_ten, subject_math, teacher_membership, period_one)
        assert (
            head_client.post("/api/v1/timetables/", data=payload, format="json").status_code == 201
        )
        second = head_client.post("/api/v1/timetables/", data=payload, format="json")
        assert second.status_code == status.HTTP_400_BAD_REQUEST

    def test_class_slot_conflict_with_another_teacher(
        self,
        head_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        other_teacher_membership,
        period_one,
    ):
        head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        response = head_client.post(
            "/api/v1/timetables/",
            data=_payload(
                academic_year,
                class_ten,
                subject_math,
                other_teacher_membership,
                period_one,
            ),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_update_and_delete(
        self,
        head_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
        period_two,
    ):
        created = head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        ).json()
        updated = head_client.patch(
            f"/api/v1/timetables/{created['id']}/",
            data={"period_id": str(period_two.id), "weekday": 2},
            format="json",
        )
        assert updated.status_code == status.HTTP_200_OK
        assert updated.json()["weekday"] == 2
        assert AuditEvent.all_objects.filter(action_code="timetable.updated").exists()

        deleted = head_client.delete(f"/api/v1/timetables/{created['id']}/")
        assert deleted.status_code == status.HTTP_204_NO_CONTENT
        assert AuditEvent.all_objects.filter(action_code="timetable.deleted").exists()


@pytest.mark.django_db
class TestTimetableScope:
    def _create(self, client, year, class_obj, subject, teacher, period, weekday=0):
        return client.post(
            "/api/v1/timetables/",
            data=_payload(year, class_obj, subject, teacher, period, weekday),
            format="json",
        )

    def test_teacher_sees_own_assignments_only(
        self,
        head_client,
        teacher_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        other_teacher_membership,
        period_one,
        period_two,
    ):
        self._create(
            head_client, academic_year, class_ten, subject_math, teacher_membership, period_one
        )
        self._create(
            head_client,
            academic_year,
            class_ten,
            subject_math,
            other_teacher_membership,
            period_two,
        )

        response = teacher_client.get("/api/v1/timetables/")
        assert response.json()["count"] == 1
        assert response.json()["results"][0]["teacher_name"] == "Teacher Amina"

    def test_student_sees_class_schedule(
        self,
        head_client,
        student_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
        enrollment,
    ):
        self._create(
            head_client, academic_year, class_ten, subject_math, teacher_membership, period_one
        )
        response = student_client.get("/api/v1/timetables/")
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["count"] == 1

    def test_other_institution_is_hidden(
        self,
        head_client,
        other_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
    ):
        created = self._create(
            head_client, academic_year, class_ten, subject_math, teacher_membership, period_one
        ).json()
        assert (
            other_client.get(f"/api/v1/timetables/{created['id']}/").status_code
            == status.HTTP_404_NOT_FOUND
        )


@pytest.mark.django_db
class TestLeaveRouting:
    def test_timetable_teachers_replace_interim_routing(
        self,
        head_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        other_teacher_membership,
        period_one,
        enrollment,
        institution_school,
        student_user,
        student_profile,
    ):
        head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        membership = __import__(
            "apps.users.models", fromlist=["InstitutionMembership"]
        ).InstitutionMembership.all_objects.get(user=student_user, institution=institution_school)
        leave = LeaveService.submit_for_student(
            institution=institution_school,
            actor_user=student_user,
            actor_membership=membership,
            start_date=datetime.date(2026, 11, 17),
            end_date=datetime.date(2026, 11, 18),
            reason="Medical",
        )
        recipients = set(
            LeaveRecipient.all_objects.filter(leave_application=leave).values_list(
                "teacher_membership_id", flat=True
            )
        )
        assert recipients == {teacher_membership.id}

    def test_fallback_preserves_all_teachers_without_timetable(
        self,
        institution_school,
        student_user,
        student_profile,
        enrollment,
        teacher_membership,
        other_teacher_membership,
    ):
        membership = __import__(
            "apps.users.models", fromlist=["InstitutionMembership"]
        ).InstitutionMembership.all_objects.get(user=student_user, institution=institution_school)
        leave = LeaveService.submit_for_student(
            institution=institution_school,
            actor_user=student_user,
            actor_membership=membership,
            start_date=datetime.date(2026, 12, 1),
            end_date=datetime.date(2026, 12, 2),
            reason="Medical",
        )
        recipients = set(
            LeaveRecipient.all_objects.filter(leave_application=leave).values_list(
                "teacher_membership_id", flat=True
            )
        )
        assert {teacher_membership.id, other_teacher_membership.id} <= recipients


@pytest.mark.django_db
class TestTimetableTimeOverlap:
    """Actual start/end overlap checks (D78 / OCE-148)."""

    def _period(self, head_teacher, institution, name, start, end, number):
        from apps.attendance.services import AttendanceService

        membership = InstitutionMembership.all_objects.get(
            user=head_teacher, institution=institution
        )
        return AttendanceService.create_period(
            institution=institution,
            actor_user=head_teacher,
            actor_membership=membership,
            name=name,
            start_time=start,
            end_time=end,
            period_number=number,
        )

    def _class_with_curriculum(self, institution, academic_year, name, code, subject, teachers):
        with tenant_context(institution.id):
            class_obj = AcademicClass.objects.create(
                institution=institution, name=name, code=code, academic_year=academic_year
            )
            link = ClassSubject.all_objects.create(
                institution=institution, academic_class=class_obj, subject=subject
            )
            for teacher in teachers:
                ClassSubjectTeacher.all_objects.create(
                    institution=institution, class_subject=link, teacher_membership=teacher
                )
        return class_obj

    def test_partial_overlap_across_classes_rejected_for_teacher(
        self,
        head_client,
        head_teacher,
        institution_school,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
    ):
        overlapping = self._period(
            head_teacher,
            institution_school,
            "Period 1B",
            datetime.time(8, 30),
            datetime.time(9, 15),
            9,
        )
        other_class = self._class_with_curriculum(
            institution_school,
            academic_year,
            "Class 9",
            "c9",
            subject_math,
            [teacher_membership],
        )
        first = head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        assert first.status_code == 201
        second = head_client.post(
            "/api/v1/timetables/",
            data=_payload(
                academic_year, other_class, subject_math, teacher_membership, overlapping
            ),
            format="json",
        )
        assert second.status_code == status.HTTP_400_BAD_REQUEST
        message = str(second.json())
        assert "Teacher Amina" in message
        assert "08:00" in message and "08:45" in message and "08:30" in message

    def test_partial_overlap_in_same_class_rejected(
        self,
        head_client,
        head_teacher,
        institution_school,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        other_teacher_membership,
        period_one,
    ):
        overlapping = self._period(
            head_teacher,
            institution_school,
            "Period 1C",
            datetime.time(8, 30),
            datetime.time(9, 15),
            10,
        )
        # Both teachers are already mapped by the autouse curriculum fixture.
        head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        response = head_client.post(
            "/api/v1/timetables/",
            data=_payload(
                academic_year,
                class_ten,
                subject_math,
                other_teacher_membership,
                overlapping,
            ),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "Class" in str(response.json())

    def test_non_overlapping_period_is_accepted(
        self,
        head_client,
        head_teacher,
        institution_school,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
    ):
        later = self._period(
            head_teacher,
            institution_school,
            "Period 1D",
            datetime.time(9, 0),
            datetime.time(9, 45),
            11,
        )
        other_class = self._class_with_curriculum(
            institution_school,
            academic_year,
            "Class 8",
            "c8",
            subject_math,
            [teacher_membership],
        )
        head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        response = head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, other_class, subject_math, teacher_membership, later),
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_update_path_rejects_overlap(
        self,
        head_client,
        head_teacher,
        institution_school,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
    ):
        overlapping = self._period(
            head_teacher,
            institution_school,
            "Period 1E",
            datetime.time(8, 30),
            datetime.time(9, 15),
            12,
        )
        other_class = self._class_with_curriculum(
            institution_school,
            academic_year,
            "Class 7",
            "c7",
            subject_math,
            [teacher_membership],
        )
        head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        second = head_client.post(
            "/api/v1/timetables/",
            data=_payload(
                academic_year,
                other_class,
                subject_math,
                teacher_membership,
                self._period(
                    head_teacher,
                    institution_school,
                    "Period 1F",
                    datetime.time(9, 0),
                    datetime.time(9, 45),
                    13,
                ),
            ),
            format="json",
        )
        assert second.status_code == 201
        response = head_client.patch(
            f"/api/v1/timetables/{second.json()['id']}/",
            data={"period_id": str(overlapping.id)},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "Teacher Amina" in str(response.json())

    def test_teacher_must_be_mapped_to_class_subject(
        self,
        head_client,
        academic_year,
        class_ten,
        subject_math,
        other_teacher_membership,
        period_one,
    ):
        ClassSubjectTeacher.all_objects.filter(teacher_membership=other_teacher_membership).delete()
        response = head_client.post(
            "/api/v1/timetables/",
            data=_payload(
                academic_year, class_ten, subject_math, other_teacher_membership, period_one
            ),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "teacher_membership_id" in response.json()

    def test_subject_must_be_linked_to_class(
        self,
        head_client,
        academic_year,
        class_ten,
        subject_math,
        teacher_membership,
        period_one,
    ):
        ClassSubject.all_objects.filter(academic_class=class_ten, subject=subject_math).delete()
        response = head_client.post(
            "/api/v1/timetables/",
            data=_payload(academic_year, class_ten, subject_math, teacher_membership, period_one),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "subject_id" in response.json()


@pytest.mark.django_db
def test_backfill_rebuilds_curriculum_without_touching_assignments(
    institution_school,
    academic_year,
    class_ten,
    subject_math,
    teacher_membership,
    period_one,
):
    """Existing timetable rows survive and yield class-subject links (D78)."""
    import importlib

    from django.apps import apps as django_apps

    assignment = TimetableAssignment.all_objects.create(
        institution=institution_school,
        academic_year=academic_year,
        academic_class=class_ten,
        subject=subject_math,
        teacher_membership=teacher_membership,
        period=period_one,
        weekday=6,
    )
    ClassSubject.all_objects.filter(academic_class=class_ten, subject=subject_math).delete()

    migration = importlib.import_module("apps.timetables.migrations.0002_backfill_class_subjects")
    migration.backfill_class_subjects(django_apps, None)

    assert TimetableAssignment.all_objects.filter(id=assignment.id).exists()
    link = ClassSubject.all_objects.get(academic_class=class_ten, subject=subject_math)
    assert link.is_active is True
    assert ClassSubjectTeacher.all_objects.filter(
        class_subject=link, teacher_membership=teacher_membership, is_active=True
    ).exists()
