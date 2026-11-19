"""Exam setup API, permission and tenant tests (OCE-41)."""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.exams.models import ExamType
from apps.exams.tests.conftest import auth_client


@pytest.fixture
def exam_type(db, institution_school):
    return ExamType.objects.create(
        institution=institution_school,
        name="Midterm",
        requires_head_teacher_approval=True,
    )


def _exam_payload(exam_type, year, class_obj, subject, **overrides):
    payload = {
        "title": "Midterm Mathematics",
        "academic_year_id": str(year.id),
        "exam_type_id": str(exam_type.id),
        "class_id": str(class_obj.id),
        "subject_id": str(subject.id),
        "exam_date": "2026-06-15",
        "maximum_marks": "100.00",
    }
    payload.update(overrides)
    return payload


@pytest.mark.django_db
class TestExamTypes:
    def test_head_teacher_creates_exam_type(self, head_client):
        response = head_client.post(
            "/api/v1/exam-types/",
            data={"name": "Final", "requires_head_teacher_approval": True},
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert AuditEvent.all_objects.filter(action_code="exam_type.created").exists()

        updated = head_client.patch(
            f"/api/v1/exam-types/{response.json()['id']}/",
            data={"name": "Final Updated"},
            format="json",
        )
        assert updated.status_code == status.HTTP_200_OK
        assert AuditEvent.all_objects.filter(action_code="exam_type.updated").exists()

    def test_teacher_cannot_create_exam_type(self, teacher_client):
        response = teacher_client.post("/api/v1/exam-types/", data={"name": "Quiz"}, format="json")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_coaching_director_can_configure_types(self, coaching_client):
        response = coaching_client.post(
            "/api/v1/exam-types/", data={"name": "Weekly Test"}, format="json"
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_duplicate_type_name_rejected(self, head_client, exam_type):
        response = head_client.post("/api/v1/exam-types/", data={"name": "Midterm"}, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestExamCreation:
    def test_teacher_creates_exam(
        self, teacher_client, exam_type, academic_year, class_ten, subject_math
    ):
        response = teacher_client.post(
            "/api/v1/exams/",
            data=_exam_payload(exam_type, academic_year, class_ten, subject_math),
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        body = response.json()
        assert body["status"] == "DRAFT"
        assert body["exam_type_name"] == "Midterm"
        assert AuditEvent.all_objects.filter(action_code="exam.created").exists()

    def test_duplicate_exam_definition_rejected(
        self, teacher_client, exam_type, academic_year, class_ten, subject_math
    ):
        payload = _exam_payload(exam_type, academic_year, class_ten, subject_math)
        assert teacher_client.post("/api/v1/exams/", data=payload, format="json").status_code == 201
        second = teacher_client.post("/api/v1/exams/", data=payload, format="json")
        assert second.status_code == status.HTTP_400_BAD_REQUEST

    def test_exam_date_outside_academic_year_rejected(
        self, teacher_client, exam_type, academic_year, class_ten, subject_math
    ):
        payload = _exam_payload(
            exam_type, academic_year, class_ten, subject_math, exam_date="2027-01-10"
        )
        response = teacher_client.post("/api/v1/exams/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_class_from_other_institution_rejected(
        self, other_client, exam_type, academic_year, other_class, subject_math
    ):
        payload = _exam_payload(exam_type, academic_year, other_class, subject_math)
        response = other_client.post("/api/v1/exams/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_student_cannot_create_or_list(
        self, student_client, exam_type, academic_year, class_ten, subject_math
    ):
        assert student_client.get("/api/v1/exams/").status_code == status.HTTP_403_FORBIDDEN
        response = student_client.post(
            "/api/v1/exams/",
            data=_exam_payload(exam_type, academic_year, class_ten, subject_math),
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_negative_maximum_marks_rejected(
        self, teacher_client, exam_type, academic_year, class_ten, subject_math
    ):
        payload = _exam_payload(
            exam_type, academic_year, class_ten, subject_math, maximum_marks="-5"
        )
        response = teacher_client.post("/api/v1/exams/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestExamScopeAndUpdates:
    def _create(self, client, exam_type, year, class_obj, subject, title="Exam"):
        return client.post(
            "/api/v1/exams/",
            data=_exam_payload(exam_type, year, class_obj, subject, title=title),
            format="json",
        ).json()

    def test_teacher_sees_only_own_exams(
        self,
        teacher_client,
        other_teacher,
        exam_type,
        academic_year,
        class_ten,
        subject_math,
    ):
        self._create(teacher_client, exam_type, academic_year, class_ten, subject_math, "Mine")

        other_client = auth_client(teacher_client, other_teacher, class_ten.institution)
        response = other_client.get("/api/v1/exams/")
        assert response.json()["count"] == 0

    def test_head_teacher_sees_all_exams(
        self,
        teacher_client,
        head_client,
        exam_type,
        academic_year,
        class_ten,
        subject_math,
    ):
        self._create(teacher_client, exam_type, academic_year, class_ten, subject_math)
        assert head_client.get("/api/v1/exams/").json()["count"] == 1

    def test_creator_updates_draft(
        self, teacher_client, exam_type, academic_year, class_ten, subject_math
    ):
        created = self._create(teacher_client, exam_type, academic_year, class_ten, subject_math)
        response = teacher_client.patch(
            f"/api/v1/exams/{created['id']}/",
            data={"title": "Updated Midterm", "maximum_marks": "80.00"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["title"] == "Updated Midterm"
        assert AuditEvent.all_objects.filter(action_code="exam.updated").exists()

    def test_non_creator_teacher_cannot_update(
        self,
        teacher_client,
        other_teacher,
        exam_type,
        academic_year,
        class_ten,
        subject_math,
    ):
        created = self._create(teacher_client, exam_type, academic_year, class_ten, subject_math)
        client = auth_client(teacher_client, other_teacher, class_ten.institution)
        response = client.patch(
            f"/api/v1/exams/{created['id']}/", data={"title": "Hijack"}, format="json"
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_head_teacher_can_update_others_draft(
        self,
        teacher_client,
        head_client,
        exam_type,
        academic_year,
        class_ten,
        subject_math,
    ):
        created = self._create(teacher_client, exam_type, academic_year, class_ten, subject_math)
        response = head_client.patch(
            f"/api/v1/exams/{created['id']}/", data={"title": "Reviewed"}, format="json"
        )
        assert response.status_code == status.HTTP_200_OK

    def test_cross_tenant_exam_is_hidden(
        self,
        teacher_client,
        other_client,
        exam_type,
        academic_year,
        class_ten,
        subject_math,
    ):
        created = self._create(teacher_client, exam_type, academic_year, class_ten, subject_math)
        assert (
            other_client.get(f"/api/v1/exams/{created['id']}/").status_code
            == status.HTTP_404_NOT_FOUND
        )
