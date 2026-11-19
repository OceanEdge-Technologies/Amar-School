"""Student CSV import tests (OCE-51 / M5.15)."""

from __future__ import annotations

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.audit.models import AuditEvent
from apps.students.models import StudentProfile
from apps.students.tests.conftest import auth_client

HEADER = (
    "student_id,name_bn,name_en,class_code,admission_number,phone_number,"
    "roll_number,guardian_name,guardian_phone,address\n"
)


def _csv(*rows: str) -> SimpleUploadedFile:
    body = HEADER + "\n".join(rows) + "\n"
    return SimpleUploadedFile("students.csv", body.encode("utf-8"), content_type="text/csv")


@pytest.fixture
def active_year(academic_year_2026):
    academic_year_2026.is_active = True
    academic_year_2026.save(update_fields=["is_active"])
    return academic_year_2026


@pytest.fixture
def import_client(head_teacher, institution_school):
    return auth_client(APIClient(), head_teacher, institution_school)


@pytest.mark.django_db
class TestStudentImport:
    def test_preview_valid_rows(self, import_client, class_grade_9, active_year):
        response = import_client.post(
            "/api/v1/students/import/preview/",
            data={"file": _csv("ST-1,রহিম,Rahim,CLS-9,,,01,,,")},
            format="multipart",
        )
        assert response.status_code == status.HTTP_200_OK
        body = response.json()
        assert body["valid"] == 1
        assert body["invalid"] == 0

    def test_commit_creates_students(self, import_client, class_grade_9, active_year):
        response = import_client.post(
            "/api/v1/students/import/commit/",
            data={"file": _csv("ST-1,রহিম,Rahim,CLS-9,,,01,,,")},
            format="multipart",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["created"] == 1
        assert StudentProfile.all_objects.filter(student_id="ST-1").exists()
        assert AuditEvent.all_objects.filter(action_code="student.imported").exists()

    def test_invalid_rows_block_commit(self, import_client, class_grade_9, active_year):
        response = import_client.post(
            "/api/v1/students/import/commit/",
            data={
                "file": _csv(
                    "ST-1,রহিম,Rahim,CLS-9,,,01,,,",
                    "ST-2,,,CLS-9,,,02,,,",
                )
            },
            format="multipart",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert StudentProfile.all_objects.count() == 0

    def test_duplicate_student_id_in_file_rejected(self, import_client, class_grade_9, active_year):
        response = import_client.post(
            "/api/v1/students/import/preview/",
            data={
                "file": _csv(
                    "ST-1,রহিম,Rahim,CLS-9,,,01,,,",
                    "ST-1,করিম,Karim,CLS-9,,,02,,,",
                )
            },
            format="multipart",
        )
        assert response.json()["invalid"] == 1

    def test_existing_student_id_rejected(
        self, import_client, class_grade_9, active_year, student_profile_1
    ):
        response = import_client.post(
            "/api/v1/students/import/preview/",
            data={"file": _csv(f"{student_profile_1.student_id},রহিম,Rahim,CLS-9,,,01,,,")},
            format="multipart",
        )
        assert response.json()["invalid"] == 1

    def test_unknown_class_rejected(self, import_client, active_year):
        response = import_client.post(
            "/api/v1/students/import/preview/",
            data={"file": _csv("ST-1,রহিম,Rahim,NO-SUCH,,,01,,,")},
            format="multipart",
        )
        assert response.json()["invalid"] == 1

    def test_missing_columns_rejected(self, import_client, active_year):
        upload = SimpleUploadedFile(
            "bad.csv", b"student_id,name_bn\nST-1,Rahim\n", content_type="text/csv"
        )
        response = import_client.post(
            "/api/v1/students/import/preview/",
            data={"file": upload},
            format="multipart",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
