"""Tenant isolation tests for the teacher module (OCE-39 / D49, D53)."""

import pytest
from rest_framework import status

from apps.teachers.tests.conftest import auth_client


@pytest.mark.django_db
class TestTeacherTenantIsolation:
    def test_directory_never_leaks_other_institution_rows(
        self,
        api_client,
        head_teacher,
        institution_school,
        teacher_profile,
        other_teacher_profile,
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/teachers/")
        ids = [row["profile_id"] for row in response.json()["results"]]
        assert str(teacher_profile.id) in ids
        assert str(other_teacher_profile.id) not in ids

    def test_foreign_profile_returns_404(
        self, api_client, head_teacher, institution_school, other_teacher_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get(f"/api/v1/teachers/{other_teacher_profile.id}/")
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_cross_tenant_update_returns_404(
        self, api_client, head_teacher, institution_school, other_teacher_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.patch(
            f"/api/v1/teachers/{other_teacher_profile.id}/",
            data={"designation": "Escalated"},
            format="json",
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_foreign_subject_is_invisible_and_unassignable(
        self, api_client, head_teacher, institution_school, teacher_profile, subject_other
    ):
        client = auth_client(api_client, head_teacher, institution_school)

        listed = client.get("/api/v1/subjects/")
        assert listed.json()["count"] == 0

        assign = client.post(
            f"/api/v1/teachers/{teacher_profile.id}/subjects/",
            data={"subject_id": str(subject_other.id)},
            format="json",
        )
        assert assign.status_code == status.HTTP_400_BAD_REQUEST

    def test_tenant_isolation_applies_to_url_scoped_routes(
        self, api_client, head_teacher, institution_school, other_teacher_profile
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get(
            f"/api/v1/institutions/{institution_school.id}/teachers/{other_teacher_profile.id}/"
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND
