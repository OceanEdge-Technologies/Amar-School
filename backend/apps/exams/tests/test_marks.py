"""Marks, approval and publication workflow tests (OCE-42)."""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.exams.models import Exam, ExamApproval, ExamMark, ExamType
from apps.exams.tests.conftest import auth_client


@pytest.fixture
def approval_type(db, institution_school):
    return ExamType.objects.create(
        institution=institution_school,
        name="Midterm",
        requires_head_teacher_approval=True,
    )


@pytest.fixture
def direct_type(db, institution_school):
    return ExamType.objects.create(
        institution=institution_school,
        name="Class Test",
        requires_head_teacher_approval=False,
    )


def _create_exam(client, exam_type, year, class_obj, subject, title="Exam"):
    response = client.post(
        "/api/v1/exams/",
        data={
            "title": title,
            "academic_year_id": str(year.id),
            "exam_type_id": str(exam_type.id),
            "class_id": str(class_obj.id),
            "subject_id": str(subject.id),
            "exam_date": "2026-06-15",
            "maximum_marks": "90.00",
        },
        format="json",
    )
    assert response.status_code == status.HTTP_201_CREATED
    return response.json()


def _marks_payload(*rows):
    return {"records": list(rows)}


def _row(enrollment, status_value="ENTERED", marks="60.00"):
    return {
        "enrollment_id": str(enrollment.id),
        "entry_status": status_value,
        "marks_obtained": marks,
    }


@pytest.mark.django_db
class TestMarksEntry:
    def test_percentage_is_derived_with_two_decimals(
        self,
        teacher_client,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        response = teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one, marks="60.00")),
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        mark = ExamMark.all_objects.get(exam_id=exam["id"])
        assert str(mark.percentage) == "66.67"
        assert AuditEvent.all_objects.filter(action_code="exam.marks_saved").exists()

    def test_absent_has_no_marks_or_percentage(
        self,
        teacher_client,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one, "ABSENT", None)),
            format="json",
        )
        mark = ExamMark.all_objects.get(exam_id=exam["id"])
        assert mark.entry_status == "ABSENT"
        assert mark.marks_obtained is None
        assert mark.percentage is None

    def test_marks_above_maximum_are_rejected(
        self,
        teacher_client,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        response = teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one, marks="95.00")),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_incomplete_marks_block_submission(
        self,
        teacher_client,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one)),
            format="json",
        )
        response = teacher_client.post(f"/api/v1/exams/{exam['id']}/submit/")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_edits_after_publication_are_blocked(
        self,
        teacher_client,
        head_client,
        direct_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
    ):
        exam = _create_exam(teacher_client, direct_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one), _row(enrollment_two)),
            format="json",
        )
        assert teacher_client.post(f"/api/v1/exams/{exam['id']}/publish/").status_code == 200

        response = teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one, marks="70.00"), _row(enrollment_two)),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert (
            teacher_client.patch(
                f"/api/v1/exams/{exam['id']}/", data={"title": "Changed"}, format="json"
            ).status_code
            == status.HTTP_400_BAD_REQUEST
        )


@pytest.mark.django_db
class TestApprovalAndPublication:
    def test_approval_required_flow_and_publish(
        self,
        teacher_client,
        head_client,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one), _row(enrollment_two)),
            format="json",
        )
        submit = teacher_client.post(f"/api/v1/exams/{exam['id']}/submit/")
        assert submit.status_code == status.HTTP_200_OK
        assert submit.json()["status"] == "SUBMITTED"
        assert AuditEvent.all_objects.filter(action_code="exam.submitted").exists()

        # Teacher cannot approve.
        assert (
            teacher_client.post(
                f"/api/v1/exams/{exam['id']}/approve/", data={}, format="json"
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )

        approve = head_client.post(
            f"/api/v1/exams/{exam['id']}/approve/",
            data={"comment": "Approved"},
            format="json",
        )
        assert approve.status_code == status.HTTP_200_OK
        assert approve.json()["status"] == "APPROVED"
        assert ExamApproval.all_objects.filter(exam_id=exam["id"], decision="APPROVED").exists()
        assert AuditEvent.all_objects.filter(action_code="exam.approved").exists()

        publish = teacher_client.post(f"/api/v1/exams/{exam['id']}/publish/")
        assert publish.status_code == status.HTTP_200_OK
        assert publish.json()["status"] == "PUBLISHED"
        assert publish.json()["published_now"] is True
        assert AuditEvent.all_objects.filter(action_code="result.published").count() == 1

        # Idempotent publish: no duplicate event.
        again = teacher_client.post(f"/api/v1/exams/{exam['id']}/publish/")
        assert again.status_code == status.HTTP_200_OK
        assert again.json()["published_now"] is False
        assert AuditEvent.all_objects.filter(action_code="result.published").count() == 1

    def test_approval_required_blocks_direct_publish(
        self,
        teacher_client,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one), _row(enrollment_two)),
            format="json",
        )
        response = teacher_client.post(f"/api/v1/exams/{exam['id']}/publish/")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_rejection_requires_comment_and_reopens_marks(
        self,
        teacher_client,
        head_client,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one), _row(enrollment_two)),
            format="json",
        )
        teacher_client.post(f"/api/v1/exams/{exam['id']}/submit/")

        no_comment = head_client.post(
            f"/api/v1/exams/{exam['id']}/reject/", data={"comment": ""}, format="json"
        )
        assert no_comment.status_code == status.HTTP_400_BAD_REQUEST

        reject = head_client.post(
            f"/api/v1/exams/{exam['id']}/reject/",
            data={"comment": "Marks need review"},
            format="json",
        )
        assert reject.status_code == status.HTTP_200_OK
        assert reject.json()["status"] == "REJECTED"
        assert AuditEvent.all_objects.filter(action_code="exam.rejected").exists()

        # Correction returns the exam to DRAFT.
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one, marks="70.00"), _row(enrollment_two)),
            format="json",
        )
        assert Exam.all_objects.get(id=exam["id"]).status == "DRAFT"

    def test_direct_publish_without_approval(
        self,
        teacher_client,
        direct_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
    ):
        exam = _create_exam(teacher_client, direct_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one), _row(enrollment_two)),
            format="json",
        )
        response = teacher_client.post(f"/api/v1/exams/{exam['id']}/publish/")
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["status"] == "PUBLISHED"

    def test_missing_maximum_marks_blocks_publication(
        self,
        teacher_client,
        direct_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
    ):
        response = teacher_client.post(
            "/api/v1/exams/",
            data={
                "title": "No Max Exam",
                "academic_year_id": str(academic_year.id),
                "exam_type_id": str(direct_type.id),
                "class_id": str(class_ten.id),
                "subject_id": str(subject_math.id),
                "exam_date": "2026-06-15",
            },
            format="json",
        )
        exam = response.json()
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(
                {
                    "enrollment_id": str(enrollment_one.id),
                    "entry_status": "ENTERED",
                    "marks_obtained": "10.00",
                },
                _row(enrollment_two, "ABSENT", None),
            ),
            format="json",
        )
        publish = teacher_client.post(f"/api/v1/exams/{exam['id']}/publish/")
        assert publish.status_code == status.HTTP_400_BAD_REQUEST

    def test_student_sees_only_published_own_results(
        self,
        teacher_client,
        head_client,
        student_client,
        direct_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
        enrollment_two,
        student_profile,
    ):
        exam = _create_exam(teacher_client, direct_type, academic_year, class_ten, subject_math)
        teacher_client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one), _row(enrollment_two)),
            format="json",
        )
        assert (
            student_client.get(f"/api/v1/exams/{exam['id']}/results/").status_code
            == status.HTTP_403_FORBIDDEN
        )

        teacher_client.post(f"/api/v1/exams/{exam['id']}/publish/")

        result = student_client.get(f"/api/v1/exams/{exam['id']}/results/")
        assert result.status_code == status.HTTP_200_OK
        assert len(result.json()["results"]) == 1
        assert result.json()["results"][0]["student_id"] == enrollment_one.student_id

        student_view = student_client.get(f"/api/v1/students/{student_profile.id}/results/")
        assert student_view.status_code == status.HTTP_200_OK
        assert len(student_view.json()["results"]) == 1

        my_results = student_client.get("/api/v1/my-results/")
        assert my_results.status_code == status.HTTP_200_OK
        assert len(my_results.json()["results"]) == 1

    def test_other_teacher_cannot_enter_marks(
        self,
        teacher_client,
        other_teacher,
        approval_type,
        academic_year,
        class_ten,
        subject_math,
        enrollment_one,
    ):
        exam = _create_exam(teacher_client, approval_type, academic_year, class_ten, subject_math)
        client = auth_client(teacher_client, other_teacher, class_ten.institution)
        response = client.put(
            f"/api/v1/exams/{exam['id']}/marks/",
            data=_marks_payload(_row(enrollment_one)),
            format="json",
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND
