"""Tests for role authorization across School and Coaching Center roles (OCE-37)."""

import datetime

import pytest
from rest_framework import status

from apps.academic.constants import ClassType
from apps.academic.services import (
    AcademicClassService,
    AcademicYearService,
    EnrollmentService,
)
from apps.academic.tests.conftest import auth_client
from apps.institutions.context import tenant_context


@pytest.mark.django_db
class TestRolePermissions:
    """Verify role permissions across Head Teacher, Coaching Director, Teacher, Staff, and Student."""

    @pytest.fixture(autouse=True)
    def setup_data(self, institution_school, institution_coaching, student_1, student_2):
        with tenant_context(institution_school.id):
            self.ay_school = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=True,
            )
            self.cls_school = AcademicClassService.create_class(
                institution=institution_school,
                name="Class 7",
            )
            self.enr_1 = EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_1,
                academic_year=self.ay_school,
                class_grade=self.cls_school,
                roll_number="01",
            )
            self.enr_2 = EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_2,
                academic_year=self.ay_school,
                class_grade=self.cls_school,
                roll_number="02",
            )

        with tenant_context(institution_coaching.id):
            self.ay_coaching = AcademicYearService.create_academic_year(
                institution=institution_coaching,
                name="Batch 2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=True,
            )
            self.batch_coaching = AcademicClassService.create_class(
                institution=institution_coaching,
                name="HSC Physics Batch A",
            )

    def test_student_can_view_calendar_classes_and_only_own_enrollments(
        self, api_client, institution_school, student_1
    ):
        auth_client(api_client, student_1, institution_school)

        # 1. Student can view academic years
        res_years = api_client.get("/api/v1/academic-years/")
        assert res_years.status_code == status.HTTP_200_OK

        # 2. Student can view classes
        res_classes = api_client.get("/api/v1/classes/")
        assert res_classes.status_code == status.HTTP_200_OK

        # 3. Student can view holidays
        res_holidays = api_client.get("/api/v1/holidays/")
        assert res_holidays.status_code == status.HTTP_200_OK

        # 4. Student listing enrollments is scoped ONLY to own enrollment records (PERM-T001)
        res_enr = api_client.get("/api/v1/enrollments/")
        assert res_enr.status_code == status.HTTP_200_OK
        assert len(res_enr.data) == 1
        assert res_enr.data[0]["id"] == str(self.enr_1.id)

        # 5. Detail of own enrollment allowed
        res_own = api_client.get(f"/api/v1/enrollments/{self.enr_1.id}/")
        assert res_own.status_code == status.HTTP_200_OK

        # 6. Detail of other student's enrollment forbidden
        res_other = api_client.get(f"/api/v1/enrollments/{self.enr_2.id}/")
        assert res_other.status_code == status.HTTP_403_FORBIDDEN

    def test_student_cannot_manage_academic_entities(
        self, api_client, institution_school, student_1
    ):
        auth_client(api_client, student_1, institution_school)

        # Cannot create academic year
        res_yr = api_client.post(
            "/api/v1/academic-years/",
            {"name": "Year 2027", "start_date": "2027-01-01", "end_date": "2027-12-31"},
            format="json",
        )
        assert res_yr.status_code == status.HTTP_403_FORBIDDEN

        # Cannot create class
        res_cls = api_client.post("/api/v1/classes/", {"name": "Class 10"}, format="json")
        assert res_cls.status_code == status.HTTP_403_FORBIDDEN

        # Cannot promote
        res_prom = api_client.post(
            f"/api/v1/enrollments/{self.enr_1.id}/promote/",
            {
                "target_academic_year_id": str(self.ay_school.id),
                "target_class_id": str(self.cls_school.id),
            },
            format="json",
        )
        assert res_prom.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_can_view_but_not_manage(self, api_client, institution_school, teacher):
        auth_client(api_client, teacher, institution_school)

        # View is allowed
        assert api_client.get("/api/v1/academic-years/").status_code == status.HTTP_200_OK
        assert api_client.get("/api/v1/classes/").status_code == status.HTTP_200_OK
        assert api_client.get("/api/v1/enrollments/").status_code == status.HTTP_200_OK

        # Management is forbidden
        res_yr = api_client.post(
            "/api/v1/academic-years/",
            {"name": "Year 2027", "start_date": "2027-01-01", "end_date": "2027-12-31"},
            format="json",
        )
        assert res_yr.status_code == status.HTTP_403_FORBIDDEN

        res_cls = api_client.post("/api/v1/classes/", {"name": "Class 10"}, format="json")
        assert res_cls.status_code == status.HTTP_403_FORBIDDEN

        res_prom = api_client.post(
            f"/api/v1/enrollments/{self.enr_1.id}/promote/",
            {
                "target_academic_year_id": str(self.ay_school.id),
                "target_class_id": str(self.cls_school.id),
            },
            format="json",
        )
        assert res_prom.status_code == status.HTTP_403_FORBIDDEN

    def test_authorized_staff_can_view_but_not_manage(
        self, api_client, institution_school, authorized_staff
    ):
        auth_client(api_client, authorized_staff, institution_school)

        assert api_client.get("/api/v1/academic-years/").status_code == status.HTTP_200_OK
        assert api_client.get("/api/v1/classes/").status_code == status.HTTP_200_OK
        assert api_client.get("/api/v1/enrollments/").status_code == status.HTTP_200_OK

        res = api_client.post("/api/v1/classes/", {"name": "Class 10"}, format="json")
        assert res.status_code == status.HTTP_403_FORBIDDEN

    def test_coaching_director_can_manage_coaching_structure(
        self, api_client, institution_coaching, coaching_director
    ):
        auth_client(api_client, coaching_director, institution_coaching)

        res = api_client.post(
            "/api/v1/classes/",
            {"name": "Medical Chemistry Batch B"},
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        assert res.data["class_type"] == ClassType.COACHING_BATCH
