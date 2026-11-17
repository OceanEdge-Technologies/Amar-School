"""REST API integration tests for Student Profiles and Enrollment Management (OCE-38 / M5.2)."""

import pytest
from rest_framework import status

from apps.students.constants import BloodGroup, Gender, StudentStatus
from apps.students.tests.conftest import auth_client


@pytest.mark.django_db
class TestStudentAPI:
    """API endpoint tests for student list, create, detail, update, and archive."""

    def test_list_students_header_scoped(
        self, api_client, head_teacher, institution_school, student_profile_1, student_profile_2
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/students/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert "results" in data
        assert len(data["results"]) == 2
        student_ids = [item["student_id"] for item in data["results"]]
        assert student_profile_1.student_id in student_ids
        assert student_profile_2.student_id in student_ids

    def test_list_students_url_scoped(
        self, api_client, head_teacher, institution_school, student_profile_1
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get(f"/api/v1/institutions/{institution_school.id}/students/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert len(data["results"]) >= 1

    def test_list_students_filter_by_search(
        self, api_client, head_teacher, institution_school, student_profile_1, student_profile_2
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/students/?search=Tanvir")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert len(data["results"]) == 1
        assert data["results"][0]["student_id"] == student_profile_1.student_id

    def test_create_student_success(
        self, api_client, head_teacher, institution_school, class_grade_9
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        payload = {
            "student_id": "STU-API-01",
            "admission_number": "ADM-API-01",
            "name_en": "API Student One",
            "name_bn": "এপিআই শিক্ষার্থী এক",
            "phone_number": "+8801899001122",
            "date_of_birth": "2011-03-25",
            "gender": Gender.FEMALE,
            "blood_group": BloodGroup.A_POSITIVE,
            "emergency_contact": "+8801700112233",
            "address": "Banani, Dhaka",
            "class_grade_id": str(class_grade_9.id),
            "roll_number": "12",
            "guardian_name": "Rafiqul Islam",
            "guardian_phone": "+8801700112233",
            "guardian_relationship": "FATHER",
        }
        response = client.post("/api/v1/students/", data=payload, format="json")
        assert response.status_code == status.HTTP_201_CREATED
        data = response.json()
        assert data["student_id"] == "STU-API-01"
        assert data["name_en"] == "API Student One"
        assert data["class_name"] == "Class 9"
        assert data["roll_number"] == "12"
        assert len(data["enrollment_history"]) == 1
        assert len(data["guardians"]) == 1
        assert data["guardians"][0]["name"] == "Rafiqul Islam"

    def test_retrieve_student_by_uuid(
        self, api_client, head_teacher, institution_school, student_profile_1
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get(f"/api/v1/students/{student_profile_1.id}/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["id"] == str(student_profile_1.id)
        assert data["student_id"] == student_profile_1.student_id

    def test_retrieve_student_by_student_id_slug(
        self, api_client, head_teacher, institution_school, student_profile_1
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get(f"/api/v1/students/{student_profile_1.student_id}/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["student_id"] == student_profile_1.student_id

    def test_update_student_profile(
        self, api_client, head_teacher, institution_school, student_profile_1
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        payload = {
            "name_en": "Tanvir Hasan Mod",
            "emergency_contact": "+8801788776655",
            "address": "Mirpur 10, Dhaka",
        }
        response = client.patch(
            f"/api/v1/students/{student_profile_1.id}/", data=payload, format="json"
        )
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["name_en"] == "Tanvir Hasan Mod"
        assert data["emergency_contact"] == "+8801788776655"
        assert data["address"] == "Mirpur 10, Dhaka"

    def test_archive_student_profile(
        self, api_client, head_teacher, institution_school, student_profile_1
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        payload = {"reason": "Completed studies at this school"}
        response = client.post(
            f"/api/v1/students/{student_profile_1.id}/archive/", data=payload, format="json"
        )
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["student"]["is_archived"] is True
        assert data["student"]["status"] == StudentStatus.ARCHIVED
        assert data["student"]["archived_reason"] == "Completed studies at this school"

        # Verify not in default list without include_archived
        list_resp = client.get("/api/v1/students/")
        assert list_resp.status_code == status.HTTP_200_OK
        ids = [item["student_id"] for item in list_resp.json()["results"]]
        assert student_profile_1.student_id not in ids

        # Verify present with include_archived=true
        arch_resp = client.get("/api/v1/students/?include_archived=true")
        assert arch_resp.status_code == status.HTTP_200_OK
        arch_ids = [item["student_id"] for item in arch_resp.json()["results"]]
        assert student_profile_1.student_id in arch_ids
