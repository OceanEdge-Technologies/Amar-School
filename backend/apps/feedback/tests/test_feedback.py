"""Feedback and observation API, moderation and privacy tests (OCE-53)."""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.feedback.tests.conftest import auth_client


def _feedback_payload(teacher_membership, subject, year, **overrides):
    payload = {
        "teacher_membership_id": teacher_membership.id,
        "subject_id": str(subject.id),
        "academic_year_id": str(year.id),
        "clarity": 5,
        "helpfulness": 4,
        "pace": 3,
        "conduct": 5,
        "effectiveness": 4,
        "comment": "Clear explanations",
    }
    payload.update(overrides)
    return payload


@pytest.mark.django_db
class TestStudentFeedback:
    def test_student_submits_feedback(
        self, student_client, teacher_membership, subject_math, academic_year, enrollment
    ):
        response = student_client.post(
            "/api/v1/feedback/teacher/",
            data=_feedback_payload(teacher_membership, subject_math, academic_year),
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["moderation_status"] == "PENDING"
        assert AuditEvent.all_objects.filter(action_code="feedback.submitted").exists()

    def test_duplicate_feedback_rejected(
        self, student_client, teacher_membership, subject_math, academic_year, enrollment
    ):
        payload = _feedback_payload(teacher_membership, subject_math, academic_year)
        assert (
            student_client.post(
                "/api/v1/feedback/teacher/", data=payload, format="json"
            ).status_code
            == 201
        )
        assert (
            student_client.post(
                "/api/v1/feedback/teacher/", data=payload, format="json"
            ).status_code
            == 400
        )

    def test_rating_out_of_range_rejected(
        self, student_client, teacher_membership, subject_math, academic_year, enrollment
    ):
        payload = _feedback_payload(teacher_membership, subject_math, academic_year, clarity=6)
        response = student_client.post("/api/v1/feedback/teacher/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_teacher_and_leadership_cannot_submit(
        self, teacher_client, head_client, teacher_membership, subject_math, academic_year
    ):
        payload = _feedback_payload(teacher_membership, subject_math, academic_year)
        for client in (teacher_client, head_client):
            assert (
                client.post("/api/v1/feedback/teacher/", data=payload, format="json").status_code
                == 403
            )


@pytest.mark.django_db
class TestModerationAndPrivacy:
    def _submit(self, student_client, teacher_membership, subject, year):
        return student_client.post(
            "/api/v1/feedback/teacher/",
            data=_feedback_payload(teacher_membership, subject, year),
            format="json",
        ).json()

    def test_pending_feedback_hidden_from_teacher(
        self,
        student_client,
        teacher_client,
        teacher_membership,
        subject_math,
        academic_year,
        enrollment,
    ):
        self._submit(student_client, teacher_membership, subject_math, academic_year)
        assert teacher_client.get("/api/v1/feedback/teacher/").json()["count"] == 0

    def test_moderation_makes_feedback_anonymous_to_teacher(
        self,
        student_client,
        teacher_client,
        head_client,
        teacher_membership,
        subject_math,
        academic_year,
        enrollment,
    ):
        feedback = self._submit(student_client, teacher_membership, subject_math, academic_year)
        response = head_client.post(
            f"/api/v1/feedback/teacher/{feedback['id']}/moderate/",
            data={"decision": "APPROVED"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert AuditEvent.all_objects.filter(action_code="feedback.moderated").exists()

        listed = teacher_client.get("/api/v1/feedback/teacher/").json()
        assert listed["count"] == 1
        assert listed["results"][0]["student_name"] == ""

    def test_teacher_cannot_moderate(
        self,
        student_client,
        teacher_client,
        teacher_membership,
        subject_math,
        academic_year,
        enrollment,
    ):
        feedback = self._submit(student_client, teacher_membership, subject_math, academic_year)
        response = teacher_client.post(
            f"/api/v1/feedback/teacher/{feedback['id']}/moderate/",
            data={"decision": "APPROVED"},
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_student_sees_own_feedback(
        self, student_client, teacher_membership, subject_math, academic_year, enrollment
    ):
        self._submit(student_client, teacher_membership, subject_math, academic_year)
        listed = student_client.get("/api/v1/feedback/teacher/").json()
        assert listed["count"] == 1
        assert listed["results"][0]["student_name"]

    def test_summary_averages_approved_only(
        self,
        student_client,
        teacher_client,
        head_client,
        teacher_membership,
        subject_math,
        academic_year,
        enrollment,
    ):
        feedback = self._submit(student_client, teacher_membership, subject_math, academic_year)
        head_client.post(
            f"/api/v1/feedback/teacher/{feedback['id']}/moderate/",
            data={"decision": "APPROVED"},
            format="json",
        )
        summary = teacher_client.get("/api/v1/feedback/teacher/summary/").json()
        assert summary["count"] == 1
        assert summary["results"][0]["responses"] == 1


@pytest.mark.django_db
class TestObservations:
    def _payload(self, year, class_obj, teacher, date="2026-06-10"):
        return {
            "academic_year_id": str(year.id),
            "class_id": str(class_obj.id),
            "teacher_membership_id": teacher.id,
            "observation_date": date,
            "regularity_notes": "Regular",
            "punctuality_notes": "On time",
            "syllabus_progress_notes": "On track",
            "observations": "Good classroom control",
            "improvement_plan": "More group work",
        }

    def test_head_teacher_creates_observation(
        self, head_client, academic_year, class_ten, teacher_membership
    ):
        response = head_client.post(
            "/api/v1/feedback/observations/",
            data=self._payload(academic_year, class_ten, teacher_membership),
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert AuditEvent.all_objects.filter(action_code="observation.created").exists()

    def test_teacher_cannot_create(
        self, teacher_client, academic_year, class_ten, teacher_membership
    ):
        response = teacher_client.post(
            "/api/v1/feedback/observations/",
            data=self._payload(academic_year, class_ten, teacher_membership),
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_observed_teacher_views_and_responds(
        self, head_client, teacher_client, academic_year, class_ten, teacher_membership
    ):
        created = head_client.post(
            "/api/v1/feedback/observations/",
            data=self._payload(academic_year, class_ten, teacher_membership),
            format="json",
        ).json()

        listed = teacher_client.get("/api/v1/feedback/observations/").json()
        assert listed["count"] == 1

        response = teacher_client.post(
            f"/api/v1/feedback/observations/{created['id']}/respond/",
            data={"response": "Agreed; will add group work."},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["teacher_response"]
        assert AuditEvent.all_objects.filter(action_code="observation.responded").exists()

    def test_other_teacher_cannot_view_or_respond(
        self,
        head_client,
        other_teacher,
        teacher_client,
        academic_year,
        class_ten,
        teacher_membership,
    ):
        created = head_client.post(
            "/api/v1/feedback/observations/",
            data=self._payload(academic_year, class_ten, teacher_membership),
            format="json",
        ).json()

        client = auth_client(teacher_client, other_teacher, class_ten.institution)
        assert client.get("/api/v1/feedback/observations/").json()["count"] == 0
        assert client.post(
            f"/api/v1/feedback/observations/{created['id']}/respond/",
            data={"response": "Nope"},
            format="json",
        ).status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

    def test_observation_date_outside_year_rejected(
        self, head_client, academic_year, class_ten, teacher_membership
    ):
        response = head_client.post(
            "/api/v1/feedback/observations/",
            data=self._payload(academic_year, class_ten, teacher_membership, date="2027-03-01"),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
