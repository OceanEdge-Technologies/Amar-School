"""Permission tests for teacher and subject endpoints (OCE-39 / D50)."""

import pytest
from rest_framework import status

from apps.teachers.tests.conftest import auth_client


@pytest.mark.django_db
class TestTeacherPermissions:
    def test_head_teacher_can_create_teacher(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "প্রধান শিক্ষক তৈরি",
                "name_en": "Created By Head",
                "phone_number": "01811100031",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_authorized_staff_can_create_teacher(
        self, api_client, authorized_staff, institution_school
    ):
        client = auth_client(api_client, authorized_staff, institution_school)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "স্টাফ তৈরি",
                "name_en": "Created By Staff",
                "phone_number": "01811100032",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_coaching_director_can_create_teacher(
        self, api_client, coaching_director, institution_coaching
    ):
        client = auth_client(api_client, coaching_director, institution_coaching)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "কোচিং শিক্ষক",
                "name_en": "Coaching Teacher",
                "phone_number": "01811100033",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_coaching_director_cannot_create_head_teacher(
        self, api_client, coaching_director, institution_coaching
    ):
        client = auth_client(api_client, coaching_director, institution_coaching)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "কোচিং প্রধান",
                "name_en": "Coaching Head",
                "phone_number": "01811100035",
                "role": "HEAD_TEACHER",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "role" in response.json()

    def test_authorized_staff_cannot_create_head_teacher(
        self, api_client, authorized_staff, institution_school
    ):
        client = auth_client(api_client, authorized_staff, institution_school)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "স্টাফ প্রধান",
                "name_en": "Staff Made Head",
                "phone_number": "01811100036",
                "role": "HEAD_TEACHER",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_head_teacher_can_create_head_teacher(
        self, api_client, head_teacher, institution_school
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "নতুন প্রধান",
                "name_en": "New Head",
                "phone_number": "01811100037",
                "role": "HEAD_TEACHER",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["role"] == "HEAD_TEACHER"

    def test_authorized_staff_can_create_teacher_role(
        self, api_client, authorized_staff, institution_school
    ):
        client = auth_client(api_client, authorized_staff, institution_school)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "স্টাফ শিক্ষক",
                "name_en": "Staff Made Teacher",
                "phone_number": "01811100038",
                "role": "TEACHER",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["role"] == "TEACHER"

    def test_teacher_can_read_but_cannot_mutate(
        self, api_client, teacher_user, institution_school, teacher_profile, subject_math
    ):
        client = auth_client(api_client, teacher_user, institution_school)

        assert client.get("/api/v1/teachers/").status_code == status.HTTP_200_OK
        assert client.get("/api/v1/subjects/").status_code == status.HTTP_200_OK
        assert (
            client.get(f"/api/v1/teachers/{teacher_profile.id}/subjects/").status_code
            == status.HTTP_200_OK
        )

        assert (
            client.post(
                "/api/v1/teachers/",
                data={
                    "name_bn": "নতুন",
                    "name_en": "New",
                    "phone_number": "01811100034",
                },
                format="json",
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )
        assert (
            client.patch(
                f"/api/v1/teachers/{teacher_profile.id}/",
                data={"designation": "Hacked"},
                format="json",
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )
        assert (
            client.post(f"/api/v1/teachers/{teacher_profile.id}/deactivate/").status_code
            == status.HTTP_403_FORBIDDEN
        )
        assert (
            client.post(
                f"/api/v1/teachers/{teacher_profile.id}/subjects/",
                data={"subject_id": str(subject_math.id)},
                format="json",
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )
        assert (
            client.post(
                "/api/v1/subjects/",
                data={"name": "Hacked Subject"},
                format="json",
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )

    def test_student_is_denied_every_teacher_endpoint(
        self, api_client, student_user, institution_school, teacher_profile, subject_math
    ):
        client = auth_client(api_client, student_user, institution_school)

        assert client.get("/api/v1/teachers/").status_code == status.HTTP_403_FORBIDDEN
        assert client.get("/api/v1/subjects/").status_code == status.HTTP_403_FORBIDDEN
        assert (
            client.get(f"/api/v1/teachers/{teacher_profile.id}/").status_code
            == status.HTTP_403_FORBIDDEN
        )
        assert (
            client.post(
                f"/api/v1/teachers/{teacher_profile.id}/subjects/",
                data={"subject_id": str(subject_math.id)},
                format="json",
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )

    def test_unauthenticated_requests_are_rejected(self, api_client, institution_school):
        api_client.credentials(HTTP_X_INSTITUTION_ID=str(institution_school.id))
        assert api_client.get("/api/v1/teachers/").status_code in (
            status.HTTP_401_UNAUTHORIZED,
            status.HTTP_403_FORBIDDEN,
        )
