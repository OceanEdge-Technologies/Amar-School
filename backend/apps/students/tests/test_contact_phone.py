"""Optional student contact phone tests (OCE-55)."""

from __future__ import annotations

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status

from apps.students.models import StudentProfile
from apps.students.tests.conftest import auth_client


@pytest.mark.django_db
class TestStudentContactPhone:
    def test_create_with_blank_contact_phone_keeps_auth_identity(
        self, api_client, head_teacher, institution_school
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/students/",
            data={"student_id": "CP-001", "name_en": "Blank Contact", "name_bn": "ফাঁকা"},
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["contact_phone"] == ""
        profile = StudentProfile.all_objects.get(student_id="CP-001")
        assert profile.contact_phone == ""
        assert profile.user.phone_number.startswith("+88019")

    def test_create_valid_contact_phone_is_normalized(
        self, api_client, head_teacher, institution_school
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/students/",
            data={
                "student_id": "CP-002",
                "name_en": "Contact Student",
                "name_bn": "যোগাযোগ",
                "contact_phone": "01812345678",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["contact_phone"] == "+8801812345678"
        assert StudentProfile.all_objects.get(student_id="CP-002").contact_phone == "+8801812345678"

    def test_invalid_contact_phone_rejected(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/students/",
            data={
                "student_id": "CP-003",
                "name_en": "Bad Contact",
                "contact_phone": "12345",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "contact_phone" in response.json()

    def test_staff_can_update_contact_phone(
        self, api_client, head_teacher, institution_school, student_profile_1
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.patch(
            f"/api/v1/students/{student_profile_1.id}/",
            data={"contact_phone": "01712345678"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["contact_phone"] == "+8801712345678"

    def test_student_can_update_own_contact_phone(
        self, api_client, student_user_1, institution_school, student_profile_1
    ):
        client = auth_client(api_client, student_user_1, institution_school)
        response = client.patch(
            "/api/v1/students/me/contact-phone/",
            data={"contact_phone": "01912345678"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["contact_phone"] == "+8801912345678"
        student_profile_1.refresh_from_db()
        assert student_profile_1.contact_phone == "+8801912345678"

    def test_student_can_clear_own_contact_phone(
        self, api_client, student_user_1, institution_school, student_profile_1
    ):
        student_profile_1.contact_phone = "+8801912345678"
        student_profile_1.save(update_fields=["contact_phone"])
        client = auth_client(api_client, student_user_1, institution_school)
        response = client.patch(
            "/api/v1/students/me/contact-phone/",
            data={"contact_phone": ""},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["contact_phone"] == ""

    def test_teacher_cannot_use_student_self_service(self, api_client, teacher, institution_school):
        client = auth_client(api_client, teacher, institution_school)
        response = client.patch(
            "/api/v1/students/me/contact-phone/",
            data={"contact_phone": "01912345678"},
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_cross_tenant_student_self_service_denied(
        self, api_client, student_user_1, institution_other
    ):
        client = auth_client(api_client, student_user_1, institution_other)
        response = client.patch(
            "/api/v1/students/me/contact-phone/",
            data={"contact_phone": "01912345678"},
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_csv_contact_phone_is_distinct_from_auth_phone(
        self, api_client, head_teacher, institution_school, class_grade_9, academic_year_2026
    ):
        academic_year_2026.is_active = True
        academic_year_2026.save(update_fields=["is_active"])
        header = (
            "student_id,name_bn,name_en,class_code,admission_number,phone_number,"
            "contact_phone,roll_number,guardian_name,guardian_phone,address\n"
        )
        body = "CP-CSV,রহিম,Rahim,CLS-9,,01811110001,01812345678,01,,,\n"
        upload = SimpleUploadedFile(
            "students.csv", (header + body).encode("utf-8"), content_type="text/csv"
        )
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/students/import/commit/",
            data={"file": upload},
            format="multipart",
        )
        assert response.status_code == status.HTTP_201_CREATED
        profile = StudentProfile.all_objects.get(student_id="CP-CSV")
        assert profile.contact_phone == "+8801812345678"
        assert profile.user.phone_number == "+8801811110001"

    def test_csv_invalid_contact_phone_rejected_in_preview(
        self, api_client, head_teacher, institution_school, class_grade_9, academic_year_2026
    ):
        academic_year_2026.is_active = True
        academic_year_2026.save(update_fields=["is_active"])
        header = (
            "student_id,name_bn,name_en,class_code,admission_number,phone_number,"
            "contact_phone,roll_number,guardian_name,guardian_phone,address\n"
        )
        body = "CP-BAD,রহিম,Rahim,CLS-9,,,12345,01,,,\n"
        upload = SimpleUploadedFile(
            "students.csv", (header + body).encode("utf-8"), content_type="text/csv"
        )
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/students/import/preview/",
            data={"file": upload},
            format="multipart",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["invalid"] == 1
