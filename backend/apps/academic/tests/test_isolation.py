"""Tests for strict multi-tenant isolation of academic structures (OCE-37)."""

import datetime

import pytest
from rest_framework import status

from apps.academic.services import (
    AcademicClassService,
    AcademicYearService,
    EnrollmentService,
)
from apps.academic.tests.conftest import auth_client
from apps.institutions.context import tenant_context


@pytest.mark.django_db
class TestTenantIsolation:
    """Verify complete isolation between institutions for all academic data."""

    @pytest.fixture(autouse=True)
    def setup_data(self, institution_school, institution_other, student_1, student_other):
        with tenant_context(institution_school.id):
            self.ay_a = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026 School A",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=True,
            )
            self.cls_a = AcademicClassService.create_class(
                institution=institution_school,
                name="Class 6 A",
            )
            self.enr_a = EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_1,
                academic_year=self.ay_a,
                class_grade=self.cls_a,
                roll_number="01",
            )

        with tenant_context(institution_other.id):
            self.ay_b = AcademicYearService.create_academic_year(
                institution=institution_other,
                name="2026 School B",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=True,
            )
            self.cls_b = AcademicClassService.create_class(
                institution=institution_other,
                name="Class 6 B",
            )
            self.enr_b = EnrollmentService.enroll_student(
                institution=institution_other,
                student=student_other,
                academic_year=self.ay_b,
                class_grade=self.cls_b,
                roll_number="01",
            )

    def test_tenant_cannot_see_other_tenants_academic_years(
        self, api_client, institution_school, head_teacher
    ):
        auth_client(api_client, head_teacher, institution_school)

        res = api_client.get("/api/v1/academic-years/")
        assert res.status_code == status.HTTP_200_OK
        ids = [item["id"] for item in res.data]
        assert str(self.ay_a.id) in ids
        assert str(self.ay_b.id) not in ids

    def test_tenant_cannot_access_other_tenants_year_detail(
        self, api_client, institution_school, head_teacher
    ):
        auth_client(api_client, head_teacher, institution_school)

        res = api_client.get(f"/api/v1/academic-years/{self.ay_b.id}/")
        assert res.status_code == status.HTTP_404_NOT_FOUND

    def test_tenant_cannot_archive_or_activate_other_tenants_year(
        self, api_client, institution_school, head_teacher
    ):
        auth_client(api_client, head_teacher, institution_school)

        res_act = api_client.post(f"/api/v1/academic-years/{self.ay_b.id}/activate/")
        assert res_act.status_code == status.HTTP_404_NOT_FOUND

        res_arch = api_client.post(f"/api/v1/academic-years/{self.ay_b.id}/archive/")
        assert res_arch.status_code == status.HTTP_404_NOT_FOUND

    def test_tenant_cannot_enroll_student_from_other_tenant(
        self, api_client, institution_school, head_teacher, student_other
    ):
        auth_client(api_client, head_teacher, institution_school)

        # Attempt to enroll student_other (who belongs only to institution_other) into institution_school
        res = api_client.post(
            "/api/v1/enrollments/",
            {
                "student": student_other.id,
                "academic_year": str(self.ay_a.id),
                "class_grade": str(self.cls_a.id),
                "roll_number": "99",
            },
            format="json",
        )
        assert res.status_code == status.HTTP_400_BAD_REQUEST

    def test_cross_tenant_promotion_rejected(self, api_client, institution_school, head_teacher):
        auth_client(api_client, head_teacher, institution_school)

        # Attempt to promote enr_a into target class of institution_other
        res = api_client.post(
            f"/api/v1/enrollments/{self.enr_a.id}/promote/",
            {
                "target_academic_year_id": str(self.ay_b.id),
                "target_class_id": str(self.cls_b.id),
            },
            format="json",
        )
        assert res.status_code == status.HTTP_404_NOT_FOUND
