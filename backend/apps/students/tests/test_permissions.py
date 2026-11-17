"""Role and permission tests for Student domain (OCE-38 / D04)."""

import pytest
from rest_framework import status

from apps.students.tests.conftest import auth_client


@pytest.mark.django_db
class TestStudentPermissions:
    """Tests enforcing D04 role matrix and self-only boundaries."""

    def test_head_teacher_can_create_student(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        payload = {
            "student_id": "STU-PERM-HT",
            "name_en": "Student HT",
            "phone_number": "+8801810000001",
        }
        resp = client.post("/api/v1/students/", data=payload, format="json")
        assert resp.status_code == status.HTTP_201_CREATED

    def test_authorized_staff_can_create_student(
        self, api_client, authorized_staff, institution_school
    ):
        client = auth_client(api_client, authorized_staff, institution_school)
        payload = {
            "student_id": "STU-PERM-STAFF",
            "name_en": "Student Staff",
            "phone_number": "+8801810000002",
        }
        resp = client.post("/api/v1/students/", data=payload, format="json")
        assert resp.status_code == status.HTTP_201_CREATED

    def test_teacher_can_read_students_but_cannot_write(
        self, api_client, teacher, institution_school, student_profile_1
    ):
        client = auth_client(api_client, teacher, institution_school)

        # GET list is allowed
        resp_list = client.get("/api/v1/students/")
        assert resp_list.status_code == status.HTTP_200_OK

        # GET detail is allowed
        resp_detail = client.get(f"/api/v1/students/{student_profile_1.id}/")
        assert resp_detail.status_code == status.HTTP_200_OK

        # POST create is forbidden
        payload = {"student_id": "STU-TEACH-FAIL", "name_en": "Fail"}
        resp_post = client.post("/api/v1/students/", data=payload, format="json")
        assert resp_post.status_code == status.HTTP_403_FORBIDDEN

        # PATCH update is forbidden
        resp_patch = client.patch(
            f"/api/v1/students/{student_profile_1.id}/",
            data={"name_en": "New Name"},
            format="json",
        )
        assert resp_patch.status_code == status.HTTP_403_FORBIDDEN

        # POST archive is forbidden
        resp_arch = client.post(
            f"/api/v1/students/{student_profile_1.id}/archive/",
            data={"reason": "test"},
            format="json",
        )
        assert resp_arch.status_code == status.HTTP_403_FORBIDDEN

    def test_student_self_only_boundary(
        self,
        api_client,
        student_user_1,
        student_user_2,
        institution_school,
        student_profile_1,
        student_profile_2,
    ):
        # Authenticate as student_user_1
        client = auth_client(api_client, student_user_1, institution_school)

        # Listing students only returns own record
        resp_list = client.get("/api/v1/students/")
        assert resp_list.status_code == status.HTTP_200_OK
        results = resp_list.json()["results"]
        assert len(results) == 1
        assert results[0]["id"] == str(student_profile_1.id)

        # Retrieving own record is allowed
        resp_own = client.get(f"/api/v1/students/{student_profile_1.id}/")
        assert resp_own.status_code == status.HTTP_200_OK

        # Retrieving another student's record is forbidden (PERM-T001)
        resp_other = client.get(f"/api/v1/students/{student_profile_2.id}/")
        assert resp_other.status_code == status.HTTP_403_FORBIDDEN

        # Student cannot create students
        resp_create = client.post(
            "/api/v1/students/", data={"student_id": "STU-STU-FAIL"}, format="json"
        )
        assert resp_create.status_code == status.HTTP_403_FORBIDDEN

        # Student cannot update students
        resp_update = client.patch(
            f"/api/v1/students/{student_profile_1.id}/",
            data={"name_en": "Hacked Name"},
            format="json",
        )
        assert resp_update.status_code == status.HTTP_403_FORBIDDEN

        # Student cannot archive students
        resp_arch = client.post(
            f"/api/v1/students/{student_profile_1.id}/archive/",
            data={"reason": "Self archive"},
            format="json",
        )
        assert resp_arch.status_code == status.HTTP_403_FORBIDDEN

    def test_non_member_access_forbidden(
        self, api_client, student_user_other, institution_school, student_profile_1
    ):
        # student_user_other is member of institution_other, not institution_school
        client = auth_client(api_client, student_user_other, institution_school)
        resp = client.get("/api/v1/students/")
        assert resp.status_code == status.HTTP_403_FORBIDDEN
