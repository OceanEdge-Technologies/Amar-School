"""REST API tests for Teacher Profiles, Subjects and Assignments (OCE-39 / D54)."""

import pytest
from rest_framework import status

from apps.teachers.tests.conftest import auth_client


@pytest.mark.django_db
class TestTeacherDirectoryAPI:
    def test_directory_returns_union_of_staff_memberships(
        self,
        api_client,
        head_teacher,
        institution_school,
        teacher_profile,
        head_profile,
        authorized_staff,
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/teachers/")
        assert response.status_code == status.HTTP_200_OK

        data = response.json()
        assert data["count"] == 3
        by_role = {row["role"]: row for row in data["results"]}
        assert by_role["TEACHER"]["profile_id"] == str(teacher_profile.id)
        assert by_role["AUTHORIZED_STAFF"]["profile_id"] is None
        assert by_role["HEAD_TEACHER"]["designation"] == "Assistant Head Teacher"

    def test_directory_is_url_scoped(
        self, api_client, head_teacher, institution_school, teacher_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get(f"/api/v1/institutions/{institution_school.id}/teachers/")
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["count"] == 2  # head teacher + teacher

    def test_search_by_bilingual_name_and_employee_code(
        self, api_client, head_teacher, institution_school, teacher_profile, head_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)

        by_name = client.get("/api/v1/teachers/?search=আমিনা")
        assert by_name.json()["count"] == 1
        assert by_name.json()["results"][0]["profile_id"] == str(teacher_profile.id)

        by_code = client.get("/api/v1/teachers/?search=EMP-000")
        assert by_code.json()["count"] == 1
        assert by_code.json()["results"][0]["profile_id"] == str(head_profile.id)

    def test_filter_by_role_designation_and_subject(
        self, api_client, head_teacher, institution_school, teacher_profile, subject_math
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        client.post(
            f"/api/v1/teachers/{teacher_profile.id}/subjects/",
            data={"subject_id": str(subject_math.id)},
            format="json",
        )

        by_role = client.get("/api/v1/teachers/?role=TEACHER")
        assert by_role.json()["count"] == 1

        by_designation = client.get("/api/v1/teachers/?designation=Mathematics")
        assert by_designation.json()["count"] == 1

        by_subject = client.get(f"/api/v1/teachers/?subject={subject_math.id}")
        assert by_subject.json()["count"] == 1

    def test_pagination_bounds(
        self, api_client, head_teacher, institution_school, teacher_profile, head_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/teachers/?limit=1&offset=0")
        assert response.json()["count"] == 2
        assert len(response.json()["results"]) == 1


@pytest.mark.django_db
class TestTeacherWriteAPI:
    def test_create_teacher(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "নাসরিন সুলতানা",
                "name_en": "Nasrin Sultana",
                "phone_number": "01811100021",
                "employee_code": "EMP-021",
                "designation": "Assistant Teacher (Bangla)",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        payload = response.json()
        assert payload["role"] == "TEACHER"
        assert payload["phone_number"] == "+8801811100021"
        assert payload["status"] == "ACTIVE"

    def test_create_duplicate_phone_returns_conflict(
        self, api_client, head_teacher, institution_school, teacher_user
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/teachers/",
            data={
                "name_bn": "নকল",
                "name_en": "Duplicate",
                "phone_number": teacher_user.phone_number,
            },
            format="json",
        )
        assert response.status_code == status.HTTP_409_CONFLICT

    def test_patch_updates_profile_only(
        self, api_client, head_teacher, institution_school, teacher_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.patch(
            f"/api/v1/teachers/{teacher_profile.id}/",
            data={"designation": "Senior Teacher", "name_en": "Amina K."},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["designation"] == "Senior Teacher"
        assert response.json()["name_en"] == "Amina K."

    @pytest.mark.parametrize(
        "field,value",
        [
            ("phone_number", "+8801811100099"),
            ("role", "HEAD_TEACHER"),
            ("status", "INACTIVE"),
        ],
    )
    def test_patch_rejects_identity_and_lifecycle_fields(
        self, api_client, head_teacher, institution_school, teacher_profile, field, value
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.patch(
            f"/api/v1/teachers/{teacher_profile.id}/",
            data={field: value},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert field in response.json()

    def test_deactivate_and_reactivate(
        self, api_client, head_teacher, institution_school, teacher_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)

        deactivated = client.post(f"/api/v1/teachers/{teacher_profile.id}/deactivate/")
        assert deactivated.status_code == status.HTTP_200_OK
        assert deactivated.json()["status"] == "INACTIVE"

        reactivated = client.post(f"/api/v1/teachers/{teacher_profile.id}/reactivate/")
        assert reactivated.status_code == status.HTTP_200_OK
        assert reactivated.json()["status"] == "ACTIVE"

    def test_unknown_teacher_returns_404(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/teachers/00000000-0000-0000-0000-000000000000/")
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_teacher_id_is_required_to_be_uuid(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/teachers/not-a-uuid/")
        assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
class TestTeacherSubjectAPI:
    def test_assign_list_and_unassign(
        self,
        api_client,
        head_teacher,
        institution_school,
        teacher_profile,
        subject_math,
        subject_physics,
    ):
        client = auth_client(api_client, head_teacher, institution_school)

        first = client.post(
            f"/api/v1/teachers/{teacher_profile.id}/subjects/",
            data={"subject_id": str(subject_math.id)},
            format="json",
        )
        assert first.status_code == status.HTTP_201_CREATED
        assert first.json()["code"] == "MATH"

        client.post(
            f"/api/v1/teachers/{teacher_profile.id}/subjects/",
            data={"subject_id": str(subject_physics.id)},
            format="json",
        )

        listed = client.get(f"/api/v1/teachers/{teacher_profile.id}/subjects/")
        assert listed.status_code == status.HTTP_200_OK
        assert listed.json()["count"] == 2

        removed = client.delete(
            f"/api/v1/teachers/{teacher_profile.id}/subjects/{subject_math.id}/"
        )
        assert removed.status_code == status.HTTP_200_OK

        remaining = client.get(f"/api/v1/teachers/{teacher_profile.id}/subjects/")
        assert remaining.json()["count"] == 1
        assert remaining.json()["results"][0]["code"] == "PHY"

    def test_assign_foreign_subject_returns_400(
        self, api_client, head_teacher, institution_school, teacher_profile, subject_other
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            f"/api/v1/teachers/{teacher_profile.id}/subjects/",
            data={"subject_id": str(subject_other.id)},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_unassign_missing_assignment_returns_400(
        self, api_client, head_teacher, institution_school, teacher_profile, subject_math
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.delete(
            f"/api/v1/teachers/{teacher_profile.id}/subjects/{subject_math.id}/"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestSubjectAPI:
    def test_list_and_create_subject(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)

        created = client.post(
            "/api/v1/subjects/",
            data={"name": "রসায়ন", "code": "CHEM"},
            format="json",
        )
        assert created.status_code == status.HTTP_201_CREATED
        subject_id = created.json()["id"]

        listed = client.get("/api/v1/subjects/")
        assert listed.status_code == status.HTTP_200_OK
        assert listed.json()["count"] == 1
        assert listed.json()["results"][0]["id"] == subject_id

    def test_duplicate_subject_name_is_case_insensitive_conflict(
        self, api_client, head_teacher, institution_school
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        client.post("/api/v1/subjects/", data={"name": "Physics", "code": "PHY"}, format="json")
        response = client.post(
            "/api/v1/subjects/", data={"name": "physics", "code": "PHY2"}, format="json"
        )
        assert response.status_code == status.HTTP_409_CONFLICT
        assert "name" in response.json()

    def test_duplicate_subject_code_returns_conflict(
        self, api_client, head_teacher, institution_school, subject_math
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/subjects/",
            data={"name": "Advanced Mathematics", "code": subject_math.code},
            format="json",
        )
        assert response.status_code == status.HTTP_409_CONFLICT
        assert "code" in response.json()

    def test_update_and_deactivate_subject(
        self, api_client, head_teacher, institution_school, subject_math
    ):
        client = auth_client(api_client, head_teacher, institution_school)

        updated = client.patch(
            f"/api/v1/subjects/{subject_math.id}/",
            data={"name": "উচ্চতর গণিত"},
            format="json",
        )
        assert updated.status_code == status.HTTP_200_OK
        assert updated.json()["name"] == "উচ্চতর গণিত"

        deactivated = client.post(f"/api/v1/subjects/{subject_math.id}/deactivate/")
        assert deactivated.status_code == status.HTTP_200_OK
        assert deactivated.json()["is_active"] is False

    def test_subject_list_filters_inactive(
        self, api_client, head_teacher, institution_school, subject_math, subject_physics
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        client.post(f"/api/v1/subjects/{subject_math.id}/deactivate/")

        active = client.get("/api/v1/subjects/?is_active=true")
        assert active.json()["count"] == 1
        assert active.json()["results"][0]["id"] == str(subject_physics.id)
