"""Tenant isolation tests for Student Profiles (OCE-38 / D01)."""

import pytest
from rest_framework import status

from apps.academic.constants import ClassType
from apps.academic.models import AcademicClass
from apps.institutions.context import tenant_context
from apps.students.models import StudentProfile
from apps.students.tests.conftest import auth_client
from apps.users.models import InstitutionMembership


@pytest.fixture
def other_tenant_student_profile(db, institution_other, student_user_other):
    with tenant_context(institution_other.id):
        mem = InstitutionMembership.all_objects.get(
            user=student_user_other, institution=institution_other
        )
        return StudentProfile.objects.create(
            institution=institution_other,
            user=student_user_other,
            membership=mem,
            student_id="STU-OTHER-001",
            admission_number="ADM-OTHER-001",
            name_en="Other Student",
        )


@pytest.fixture
def other_tenant_class(db, institution_other):
    with tenant_context(institution_other.id):
        return AcademicClass.objects.create(
            institution=institution_other,
            name="Other Class 9",
            code="OTH-CLS-9",
            class_type=ClassType.CLASS_GRADE,
            sort_order=9,
        )


@pytest.mark.django_db
class TestStudentTenantIsolation:
    """Strict multi-tenant isolation tests (PRD TEN-001, TEN-002, TEN-004, TEN-006)."""

    def test_list_does_not_leak_cross_tenant_students(
        self,
        api_client,
        head_teacher,
        institution_school,
        student_profile_1,
        other_tenant_student_profile,
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.get("/api/v1/students/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()["results"]
        returned_ids = [item["id"] for item in data]

        assert str(student_profile_1.id) in returned_ids
        assert str(other_tenant_student_profile.id) not in returned_ids

    def test_retrieve_cross_tenant_student_returns_404(
        self,
        api_client,
        head_teacher,
        institution_school,
        other_tenant_student_profile,
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        # Attempt to retrieve other tenant's student using institution_school credentials
        response = client.get(f"/api/v1/students/{other_tenant_student_profile.id}/")
        assert response.status_code == status.HTTP_404_NOT_FOUND

        # Also via student_id string slug
        response_slug = client.get(f"/api/v1/students/{other_tenant_student_profile.student_id}/")
        assert response_slug.status_code == status.HTTP_404_NOT_FOUND

    def test_update_cross_tenant_student_returns_404(
        self,
        api_client,
        head_teacher,
        institution_school,
        other_tenant_student_profile,
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.patch(
            f"/api/v1/students/{other_tenant_student_profile.id}/",
            data={"name_en": "Malicious Update"},
            format="json",
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_archive_cross_tenant_student_returns_404(
        self,
        api_client,
        head_teacher,
        institution_school,
        other_tenant_student_profile,
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            f"/api/v1/students/{other_tenant_student_profile.id}/archive/",
            data={"reason": "Cross-tenant attack"},
            format="json",
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_cannot_enroll_student_into_another_tenant_class(
        self,
        api_client,
        head_teacher,
        institution_school,
        other_tenant_class,
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        payload = {
            "student_id": "STU-CROSS-CLASS",
            "name_en": "Student Cross Class",
            "phone_number": "+8801899112233",
            "class_grade_id": str(other_tenant_class.id),
        }
        response = client.post("/api/v1/students/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        data = response.json()
        assert "class_grade" in data
