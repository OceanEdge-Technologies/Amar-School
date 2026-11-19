"""Teacher CSV import tests (OCE-52 / M5.16)."""

from __future__ import annotations

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.audit.models import AuditEvent
from apps.teachers.models import TeacherProfile
from apps.teachers.tests.conftest import auth_client

HEADER = "name_bn,name_en,phone_number,role,employee_code,designation\n"


def _csv(*rows: str) -> SimpleUploadedFile:
    body = HEADER + "\n".join(rows) + "\n"
    return SimpleUploadedFile("teachers.csv", body.encode("utf-8"), content_type="text/csv")


@pytest.fixture
def import_client(head_teacher, institution_school):
    return auth_client(APIClient(), head_teacher, institution_school)


@pytest.mark.django_db
class TestTeacherImport:
    def test_preview_valid_rows(self, import_client):
        response = import_client.post(
            "/api/v1/teachers/import/preview/",
            data={"file": _csv("আমিনা,Amina,+8801811111111,TEACHER,EMP-1,Assistant Teacher")},
            format="multipart",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["valid"] == 1

    def test_preview_valid_teacher_rows(self, import_client):
        response = import_client.post(
            "/api/v1/teachers/import/preview/",
            data={
                "file": _csv(
                    "আমিনা,Amina,+8801811111111,TEACHER,EMP-1,Assistant Teacher",
                    "করিম,Karim,+8801811111112,TEACHER,EMP-2,Assistant Teacher",
                )
            },
            format="multipart",
        )
        body = response.json()
        assert response.status_code == status.HTTP_200_OK
        assert body["valid"] == 2
        assert {row["role"] for row in body["preview"]} == {"TEACHER"}

    def test_preview_rejects_coaching_head_teacher_row(
        self, coaching_director, institution_coaching
    ):
        client = auth_client(APIClient(), coaching_director, institution_coaching)
        response = client.post(
            "/api/v1/teachers/import/preview/",
            data={"file": _csv("প্রধান,Head,+8801811111113,HEAD_TEACHER,EMP-3,Head Teacher")},
            format="multipart",
        )
        body = response.json()
        assert response.status_code == status.HTTP_200_OK
        assert body["invalid"] == 1
        assert any("institution type" in error for error in body["errors"][0]["errors"])

    def test_preview_rejects_head_teacher_row_for_authorized_staff(
        self, authorized_staff, institution_school
    ):
        client = auth_client(APIClient(), authorized_staff, institution_school)
        response = client.post(
            "/api/v1/teachers/import/preview/",
            data={"file": _csv("প্রধান,Head,+8801811111114,HEAD_TEACHER,EMP-4,Head Teacher")},
            format="multipart",
        )
        body = response.json()
        assert response.status_code == status.HTTP_200_OK
        assert body["invalid"] == 1
        assert any("leadership" in error for error in body["errors"][0]["errors"])

    def test_commit_rejects_head_teacher_row_for_authorized_staff_atomically(
        self, authorized_staff, institution_school
    ):
        client = auth_client(APIClient(), authorized_staff, institution_school)
        response = client.post(
            "/api/v1/teachers/import/commit/",
            data={
                "file": _csv(
                    "আমিনা,Amina,+8801811111115,TEACHER,EMP-5,Assistant Teacher",
                    "প্রধান,Head,+8801811111116,HEAD_TEACHER,EMP-6,Head Teacher",
                )
            },
            format="multipart",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.json()["created"] == 0
        assert TeacherProfile.all_objects.count() == 0

    def test_commit_creates_teacher(self, import_client, institution_school):
        response = import_client.post(
            "/api/v1/teachers/import/commit/",
            data={"file": _csv("আমিনা,Amina,+8801811111111,TEACHER,EMP-1,Assistant Teacher")},
            format="multipart",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["created"] == 1
        assert TeacherProfile.all_objects.filter(
            institution=institution_school, employee_code="EMP-1"
        ).exists()
        assert AuditEvent.all_objects.filter(action_code="teacher.imported").exists()

    def test_invalid_row_blocks_commit(self, import_client):
        response = import_client.post(
            "/api/v1/teachers/import/commit/",
            data={
                "file": _csv(
                    "আমিনা,Amina,+8801811111111,TEACHER,EMP-1,Teacher",
                    "করিম,,+8801811111112,TEACHER,EMP-2,Teacher",
                )
            },
            format="multipart",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert TeacherProfile.all_objects.count() == 0

    def test_duplicate_phone_in_file_rejected(self, import_client):
        response = import_client.post(
            "/api/v1/teachers/import/preview/",
            data={
                "file": _csv(
                    "আমিনা,Amina,+8801811111111,TEACHER,EMP-1,Teacher",
                    "করিম,Karim,+8801811111111,TEACHER,EMP-2,Teacher",
                )
            },
            format="multipart",
        )
        assert response.json()["invalid"] == 1

    def test_existing_teacher_phone_rejected(self, import_client, teacher_user):
        response = import_client.post(
            "/api/v1/teachers/import/preview/",
            data={"file": _csv(f"আমিনা,Amina,{teacher_user.phone_number},TEACHER,EMP-3,Teacher")},
            format="multipart",
        )
        assert response.json()["invalid"] == 1

    def test_invalid_phone_and_role_rejected(self, import_client):
        response = import_client.post(
            "/api/v1/teachers/import/preview/",
            data={"file": _csv("আমিনা,Amina,12345,PRINCIPAL,,Teacher")},
            format="multipart",
        )
        body = response.json()
        assert body["invalid"] == 1
        assert len(body["errors"][0]["errors"]) >= 2

    def test_teacher_cannot_import(self, teacher_user, institution_school):
        client = auth_client(APIClient(), teacher_user, institution_school)
        response = client.post(
            "/api/v1/teachers/import/preview/",
            data={"file": _csv("আমিনা,Amina,+8801811111111,TEACHER,,Teacher")},
            format="multipart",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_missing_columns_rejected(self, import_client):
        upload = SimpleUploadedFile(
            "bad.csv", b"name_en,phone_number\nAmina,+8801811111111\n", content_type="text/csv"
        )
        response = import_client.post(
            "/api/v1/teachers/import/preview/",
            data={"file": upload},
            format="multipart",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
