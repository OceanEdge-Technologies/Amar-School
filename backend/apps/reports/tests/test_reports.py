"""Reporting API tests under the approved D77 policy (OCE-49)."""

from __future__ import annotations

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework import status

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import Enrollment
from apps.common.audit.models import AuditEvent
from apps.institutions.context import tenant_context
from apps.reports.services import ReportService
from apps.students.models import StudentProfile
from apps.users.models import User, UserStatus


@pytest.mark.django_db
class TestReportPermissions:
    def test_head_teacher_can_view(self, head_client):
        assert head_client.get("/api/v1/reports/summary/").status_code == status.HTTP_200_OK

    def test_teacher_cannot_view(self, teacher_client):
        assert (
            teacher_client.get("/api/v1/reports/summary/").status_code == status.HTTP_403_FORBIDDEN
        )


@pytest.mark.django_db
class TestSummaryMetrics:
    def test_attendance_percentage_includes_approved_leave(self, head_client, attendance_records):
        response = head_client.get("/api/v1/reports/summary/")
        assert response.status_code == status.HTTP_200_OK
        body = response.json()
        assert body["attendance"]["recorded_periods"] == 4
        assert body["attendance"]["present"] == 2
        assert body["attendance"]["absent"] == 1
        assert body["attendance"]["approved_leave"] == 1
        assert body["attendance"]["attendance_percentage"] == 50.0

    def test_average_marks_percentage_and_coverage(self, head_client, published_exam, exam_marks):
        body = head_client.get("/api/v1/reports/summary/").json()
        assert body["results"]["average_marks_percentage"] == 80.0
        coverage = body["results"]["coverage"][0]
        assert coverage["total_students"] == 1
        assert coverage["entered"] == 1
        assert coverage["not_entered"] == 0
        assert coverage["coverage_percentage"] == 100.0

    def test_monthly_attendance_trend(self, head_client, attendance_records):
        body = head_client.get("/api/v1/reports/summary/").json()
        assert body["monthly_attendance"][0]["label"] == "2026-01"
        assert body["monthly_attendance"][0]["attendance_percentage"] == 50.0


@pytest.mark.django_db
class TestMonthlyReport:
    def test_monthly_report_fields_and_formula(self, head_client, attendance_records):
        response = head_client.get("/api/v1/reports/attendance/monthly/?month=2026-01")
        assert response.status_code == status.HTTP_200_OK
        body = response.json()
        row = body["results"][0]
        assert row["student_id"] == "ST-2026-1001"
        assert row["recorded_periods"] == 4
        assert row["present"] == 2
        assert row["absent"] == 1
        assert row["approved_leave"] == 1
        assert row["attendance_percentage"] == 50.0
        assert body["timezone"] == "Asia/Dhaka"
        assert AuditEvent.all_objects.filter(action_code="report.monthly_viewed").exists()

    def test_monthly_report_query_count_is_constant(
        self, institution_school, academic_year, class_ten, attendance_records
    ):
        with tenant_context(institution_school.id):
            for index in range(2, 5):
                user = User.objects.create_user(
                    phone_number=f"+8801788810{index:03d}",
                    pin="1357",
                    name=f"Student {index}",
                    status=UserStatus.ACTIVE,
                )
                StudentProfile.all_objects.create(
                    institution=institution_school,
                    user=user,
                    student_id=f"ST-2026-10{index:02d}",
                    name_en=f"Student {index}",
                    status="ACTIVE",
                )
                Enrollment.objects.create(
                    institution=institution_school,
                    student=user,
                    academic_year=academic_year,
                    class_grade=class_ten,
                    status=EnrollmentStatus.ACTIVE,
                    start_date=academic_year.start_date,
                )

        with CaptureQueriesContext(connection) as queries:
            report = ReportService.monthly_attendance(institution_school, month="2026-01")

        assert report["count"] == 4
        # Fixed query budget: active year, annotated enrollments, profiles.
        assert len(queries) <= 3

    def test_month_without_records_includes_active_students(
        self, head_client, attendance_records, enrollment
    ):
        body = head_client.get("/api/v1/reports/attendance/monthly/?month=2026-03").json()
        assert body["count"] == 1
        assert body["results"][0]["recorded_periods"] == 0
        assert body["results"][0]["attendance_percentage"] == 0.0

    def test_invalid_month_rejected(self, head_client):
        response = head_client.get("/api/v1/reports/attendance/monthly/?month=2026-13")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
