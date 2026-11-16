"""Tests for Academic Structure REST API endpoints (OCE-37)."""

import datetime

import pytest
from rest_framework import status

from apps.academic.constants import (
    AcademicYearStatus,
    ClassType,
    EnrollmentStatus,
    HolidayType,
)
from apps.academic.services import AcademicClassService, AcademicYearService
from apps.academic.tests.conftest import auth_client
from apps.institutions.context import tenant_context


@pytest.mark.django_db
class TestAcademicYearApi:
    """Tests for AcademicYear REST API endpoints."""

    def test_head_teacher_can_create_list_activate_archive_year(
        self, api_client, institution_school, head_teacher
    ):
        auth_client(api_client, head_teacher, institution_school)

        # 1. Create Academic Year
        create_payload = {
            "name": "2026 Academic Year",
            "code": "ay-2026",
            "start_date": "2026-01-01",
            "end_date": "2026-12-31",
            "is_active": False,
        }
        res = api_client.post(
            f"/api/v1/institutions/{institution_school.id}/academic-years/",
            create_payload,
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        year_id = res.data["id"]
        assert res.data["name"] == "2026 Academic Year"
        assert res.data["status"] == AcademicYearStatus.PLANNED
        assert res.data["is_active"] is False

        # 2. List Academic Years
        list_res = api_client.get(f"/api/v1/institutions/{institution_school.id}/academic-years/")
        assert list_res.status_code == status.HTTP_200_OK
        assert len(list_res.data) == 1

        # 3. Activate Academic Year
        act_res = api_client.post(
            f"/api/v1/institutions/{institution_school.id}/academic-years/{year_id}/activate/"
        )
        assert act_res.status_code == status.HTTP_200_OK
        assert act_res.data["is_active"] is True
        assert act_res.data["status"] == AcademicYearStatus.ACTIVE

        # 4. Retrieve detail
        det_res = api_client.get(
            f"/api/v1/institutions/{institution_school.id}/academic-years/{year_id}/"
        )
        assert det_res.status_code == status.HTTP_200_OK
        assert det_res.data["is_active"] is True

        # 5. Archive Academic Year
        arch_res = api_client.post(
            f"/api/v1/institutions/{institution_school.id}/academic-years/{year_id}/archive/"
        )
        assert arch_res.status_code == status.HTTP_200_OK
        assert arch_res.data["status"] == AcademicYearStatus.ARCHIVED
        assert arch_res.data["is_active"] is False


@pytest.mark.django_db
class TestAcademicClassApi:
    """Tests for AcademicClass / Coaching Batch REST API endpoints."""

    def test_create_and_archive_school_class(self, api_client, institution_school, head_teacher):
        auth_client(api_client, head_teacher, institution_school)

        # Create class
        res = api_client.post(
            "/api/v1/classes/",
            {
                "name": "Class 7",
                "code": "c7",
                "sort_order": 7,
                "capacity": 60,
            },
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        class_id = res.data["id"]
        assert res.data["class_type"] == ClassType.CLASS_GRADE
        assert res.data["is_active"] is True

        # Archive class
        arch_res = api_client.post(f"/api/v1/classes/{class_id}/archive/")
        assert arch_res.status_code == status.HTTP_200_OK
        assert arch_res.data["is_active"] is False

    def test_coaching_director_can_create_batch(
        self, api_client, institution_coaching, coaching_director
    ):
        auth_client(api_client, coaching_director, institution_coaching)

        res = api_client.post(
            f"/api/v1/institutions/{institution_coaching.id}/classes/",
            {
                "name": "HSC Math Morning Batch",
                "code": "hsc-math-m",
                "capacity": 35,
            },
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        assert res.data["class_type"] == ClassType.COACHING_BATCH


@pytest.mark.django_db
class TestHolidayApi:
    """Tests for Holiday REST API endpoints."""

    def test_create_list_update_delete_holiday(self, api_client, institution_school, head_teacher):
        auth_client(api_client, head_teacher, institution_school)

        # Create holiday
        res = api_client.post(
            "/api/v1/holidays/",
            {
                "name": "Pohela Boishakh",
                "start_date": "2026-04-14",
                "end_date": "2026-04-14",
                "holiday_type": HolidayType.NATIONAL,
            },
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        holiday_id = res.data["id"]

        # List holidays
        list_res = api_client.get("/api/v1/holidays/")
        assert list_res.status_code == status.HTTP_200_OK
        assert len(list_res.data) == 1

        # Update holiday
        patch_res = api_client.patch(
            f"/api/v1/holidays/{holiday_id}/",
            {"description": "Bengali New Year Observance"},
            format="json",
        )
        assert patch_res.status_code == status.HTTP_200_OK
        assert patch_res.data["description"] == "Bengali New Year Observance"

        # Delete holiday
        del_res = api_client.delete(f"/api/v1/holidays/{holiday_id}/")
        assert del_res.status_code == status.HTTP_204_NO_CONTENT


@pytest.mark.django_db
class TestEnrollmentApi:
    """Tests for Enrollment REST API endpoints, individual & bulk promotion, and withdrawal."""

    def test_enrollment_lifecycle_via_api(
        self, api_client, institution_school, head_teacher, student_1
    ):
        auth_client(api_client, head_teacher, institution_school)

        with tenant_context(institution_school.id):
            ay_2025 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2025",
                start_date=datetime.date(2025, 1, 1),
                end_date=datetime.date(2025, 12, 31),
                is_active=True,
            )
            ay_2026 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=False,
            )
            cls_6 = AcademicClassService.create_class(
                institution=institution_school, name="Class 6"
            )
            cls_7 = AcademicClassService.create_class(
                institution=institution_school, name="Class 7"
            )

        # 1. Enroll student in Class 6
        enroll_res = api_client.post(
            "/api/v1/enrollments/",
            {
                "student": student_1.id,
                "academic_year": str(ay_2025.id),
                "class_grade": str(cls_6.id),
                "roll_number": "15",
                "start_date": "2025-01-01",
            },
            format="json",
        )
        assert enroll_res.status_code == status.HTTP_201_CREATED
        enrollment_id = enroll_res.data["id"]
        assert enroll_res.data["roll_number"] == "15"
        assert enroll_res.data["status"] == EnrollmentStatus.ACTIVE

        # 2. Promote student to Class 7 (2026)
        promote_res = api_client.post(
            f"/api/v1/enrollments/{enrollment_id}/promote/",
            {
                "target_academic_year_id": str(ay_2026.id),
                "target_class_id": str(cls_7.id),
                "new_roll_number": "08",
                "remarks": "Promoted with honors",
            },
            format="json",
        )
        assert promote_res.status_code == status.HTTP_201_CREATED
        new_enrollment_id = promote_res.data["id"]
        assert new_enrollment_id != enrollment_id
        assert promote_res.data["roll_number"] == "08"
        assert str(promote_res.data["previous_enrollment"]) == str(enrollment_id)
        assert promote_res.data["previous_class_name"] == "Class 6"

        # 3. Withdraw from new enrollment
        withdraw_res = api_client.post(
            f"/api/v1/enrollments/{new_enrollment_id}/withdraw/",
            {"effective_date": "2026-06-30", "remarks": "Transferred out"},
            format="json",
        )
        assert withdraw_res.status_code == status.HTTP_200_OK
        assert withdraw_res.data["status"] == EnrollmentStatus.WITHDRAWN

    def test_bulk_promote_via_api(
        self, api_client, institution_school, head_teacher, student_1, student_2
    ):
        auth_client(api_client, head_teacher, institution_school)

        with tenant_context(institution_school.id):
            ay_2025 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2025",
                start_date=datetime.date(2025, 1, 1),
                end_date=datetime.date(2025, 12, 31),
            )
            ay_2026 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
            cls_8 = AcademicClassService.create_class(
                institution=institution_school, name="Class 8"
            )
            cls_9 = AcademicClassService.create_class(
                institution=institution_school, name="Class 9"
            )

            api_client.post(
                "/api/v1/enrollments/",
                {
                    "student": student_1.id,
                    "academic_year": str(ay_2025.id),
                    "class_grade": str(cls_8.id),
                    "roll_number": "01",
                    "start_date": "2025-01-01",
                },
                format="json",
            )
            api_client.post(
                "/api/v1/enrollments/",
                {
                    "student": student_2.id,
                    "academic_year": str(ay_2025.id),
                    "class_grade": str(cls_8.id),
                    "roll_number": "02",
                    "start_date": "2025-01-01",
                },
                format="json",
            )

        # Bulk promote
        res = api_client.post(
            "/api/v1/enrollments/bulk-promote/",
            {
                "source_class_id": str(cls_8.id),
                "source_academic_year_id": str(ay_2025.id),
                "target_class_id": str(cls_9.id),
                "target_academic_year_id": str(ay_2026.id),
            },
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        assert res.data["promoted_count"] == 2


@pytest.mark.django_db
class TestSectionEndpointAbsence:
    """CRITICAL ARCHITECTURAL TEST (DEC-05, OCE-37):

    Section management MUST NOT be exposed in Release One API.
    """

    def test_section_endpoints_do_not_exist(self, api_client, institution_school, head_teacher):
        auth_client(api_client, head_teacher, institution_school)
        res = api_client.get("/api/v1/sections/")
        assert res.status_code == status.HTTP_404_NOT_FOUND
