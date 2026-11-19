"""Timetable API, conflict, scope and leave-routing tests (OCE-57)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.leaves.models import LeaveRecipient
from apps.leaves.services import LeaveService
from apps.timetables.models import TimetableAssignment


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
