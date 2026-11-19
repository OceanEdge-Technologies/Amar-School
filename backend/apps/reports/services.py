"""Reporting services (OCE-49 / M5.13) under the approved D77 policy."""

from __future__ import annotations

import calendar
import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db.models import Avg, Count, Q
from django.db.models.functions import ExtractMonth, ExtractYear
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicYear, Enrollment
from apps.attendance.constants import AttendanceStatus
from apps.attendance.models import AttendanceRecord
from apps.exams.models import Exam, ExamMark, ExamMarkEntryStatus, ExamStatus
from apps.institutions.models import Institution
from apps.students.models import StudentProfile


def _percentage(numerator: int, denominator: int) -> float:
    if denominator == 0:
        return 0.0
    return float(
        (Decimal(numerator) / Decimal(denominator) * Decimal("100")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
    )


class ReportService:
    @classmethod
    def _date_range(cls, academic_year: AcademicYear | None, date_from, date_to):
        if date_from or date_to:
            return date_from, date_to
        if academic_year:
            return academic_year.start_date, academic_year.end_date
        today = timezone.localdate()
        return datetime.date(today.year, 1, 1), datetime.date(today.year, 12, 31)

    @classmethod
    def summary(
        cls,
        institution: Institution,
        *,
        academic_year_id=None,
        class_id=None,
        date_from=None,
        date_to=None,
    ) -> dict[str, Any]:
        academic_year = None
        if academic_year_id:
            academic_year = AcademicYear.all_objects.filter(
                institution=institution, id=academic_year_id
            ).first()
            if academic_year is None:
                raise ValidationError({"academic_year_id": _("Academic year not found.")})
        else:
            academic_year = AcademicYear.all_objects.filter(
                institution=institution, is_active=True
            ).first()

        start, end = cls._date_range(academic_year, date_from, date_to)
        attendance = AttendanceRecord.all_objects.filter(institution=institution)
        if start:
            attendance = attendance.filter(attendance_date__gte=start)
        if end:
            attendance = attendance.filter(attendance_date__lte=end)
        if class_id:
            attendance = attendance.filter(enrollment__class_grade_id=class_id)
        if academic_year:
            attendance = attendance.filter(enrollment__academic_year=academic_year)

        counts = attendance.aggregate(
            present=Count("id", filter=Q(status=AttendanceStatus.PRESENT)),
            absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
            approved_leave=Count("id", filter=Q(status=AttendanceStatus.APPROVED_LEAVE)),
            total=Count("id"),
        )
        attendance_total = counts["total"]
        attendance_summary = {
            "recorded_periods": attendance_total,
            "present": counts["present"],
            "absent": counts["absent"],
            "approved_leave": counts["approved_leave"],
            "attendance_percentage": _percentage(counts["present"], attendance_total),
        }

        monthly_rows = (
            attendance.annotate(
                year=ExtractYear("attendance_date"),
                month=ExtractMonth("attendance_date"),
            )
            .values("year", "month")
            .annotate(
                present=Count("id", filter=Q(status=AttendanceStatus.PRESENT)),
                absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
                approved_leave=Count("id", filter=Q(status=AttendanceStatus.APPROVED_LEAVE)),
                total=Count("id"),
            )
            .order_by("year", "month")
        )
        monthly_attendance = [
            {
                "year": row["year"],
                "month": row["month"],
                "label": f"{row['year']}-{row['month']:02d}",
                "present": row["present"],
                "absent": row["absent"],
                "approved_leave": row["approved_leave"],
                "recorded_periods": row["total"],
                "attendance_percentage": _percentage(row["present"], row["total"]),
            }
            for row in monthly_rows
        ]

        exams = Exam.all_objects.filter(institution=institution)
        if academic_year:
            exams = exams.filter(academic_year=academic_year)
        if class_id:
            exams = exams.filter(academic_class_id=class_id)
        exams = exams.select_related("academic_class", "subject").order_by("-exam_date")

        published_marks = ExamMark.all_objects.filter(
            institution=institution,
            exam__status=ExamStatus.PUBLISHED,
            percentage__isnull=False,
        )
        if academic_year:
            published_marks = published_marks.filter(exam__academic_year=academic_year)
        if class_id:
            published_marks = published_marks.filter(exam__academic_class_id=class_id)
        average = published_marks.aggregate(value=Avg("percentage"))["value"]

        coverage = []
        for exam in exams:
            enrollment_count = Enrollment.all_objects.filter(
                institution=institution,
                class_grade=exam.academic_class,
                academic_year=exam.academic_year,
                status=EnrollmentStatus.ACTIVE,
            ).count()
            marks = ExamMark.all_objects.filter(exam=exam)
            entered = marks.filter(entry_status=ExamMarkEntryStatus.ENTERED).count()
            absent = marks.filter(entry_status=ExamMarkEntryStatus.ABSENT).count()
            not_entered = max(enrollment_count - entered - absent, 0)
            coverage.append(
                {
                    "exam_id": str(exam.id),
                    "title": exam.title,
                    "class_name": exam.academic_class.name,
                    "subject_name": exam.subject.name,
                    "status": exam.status,
                    "exam_date": exam.exam_date,
                    "total_students": enrollment_count,
                    "entered": entered,
                    "absent": absent,
                    "not_entered": not_entered,
                    "coverage_percentage": _percentage(entered + absent, enrollment_count),
                }
            )

        return {
            "filters": {
                "academic_year_id": str(academic_year.id) if academic_year else None,
                "academic_year_name": academic_year.name if academic_year else None,
                "class_id": str(class_id) if class_id else None,
                "from": start.isoformat() if start else None,
                "to": end.isoformat() if end else None,
            },
            "attendance": attendance_summary,
            "results": {
                "average_marks_percentage": float(round(average, 2))
                if average is not None
                else None,
                "published_marks_entries": published_marks.count(),
                "coverage": coverage,
            },
            "monthly_attendance": monthly_attendance,
        }

    @classmethod
    def monthly_attendance(
        cls,
        institution: Institution,
        *,
        month: str,
        class_id=None,
    ) -> dict[str, Any]:
        try:
            year_value, month_value = (int(part) for part in month.split("-"))
            start = datetime.date(year_value, month_value, 1)
        except (ValueError, TypeError) as exc:
            raise ValidationError({"month": _("Use YYYY-MM format.")}) from exc
        last_day = calendar.monthrange(start.year, start.month)[1]
        end = datetime.date(start.year, start.month, last_day)

        active_year = AcademicYear.all_objects.filter(
            institution=institution, is_active=True
        ).first()
        enrollments = (
            Enrollment.all_objects.filter(institution=institution, status=EnrollmentStatus.ACTIVE)
            .select_related("student", "class_grade")
            .annotate(
                recorded_periods=Count(
                    "attendance_records",
                    filter=Q(
                        attendance_records__institution=institution,
                        attendance_records__attendance_date__range=(start, end),
                    ),
                ),
                present_count=Count(
                    "attendance_records",
                    filter=Q(
                        attendance_records__institution=institution,
                        attendance_records__attendance_date__range=(start, end),
                        attendance_records__status=AttendanceStatus.PRESENT,
                    ),
                ),
                absent_count=Count(
                    "attendance_records",
                    filter=Q(
                        attendance_records__institution=institution,
                        attendance_records__attendance_date__range=(start, end),
                        attendance_records__status=AttendanceStatus.ABSENT,
                    ),
                ),
                approved_leave_count=Count(
                    "attendance_records",
                    filter=Q(
                        attendance_records__institution=institution,
                        attendance_records__attendance_date__range=(start, end),
                        attendance_records__status=AttendanceStatus.APPROVED_LEAVE,
                    ),
                ),
            )
        )
        if active_year:
            enrollments = enrollments.filter(academic_year=active_year)
        if class_id:
            enrollments = enrollments.filter(class_grade_id=class_id)
        profiles = {
            profile.user_id: profile
            for profile in StudentProfile.all_objects.filter(
                institution=institution,
                user_id__in=enrollments.values_list("student_id", flat=True),
            )
        }

        rows = []
        for enrollment in enrollments:
            profile = profiles.get(enrollment.student_id)
            rows.append(
                {
                    "student_profile_id": str(profile.id) if profile else None,
                    "student_id": profile.student_id if profile else "",
                    "student_user_id": enrollment.student_id,
                    "student_name": profile.display_name if profile else enrollment.student.name,
                    "class_name": enrollment.class_grade.name,
                    "month": start.strftime("%Y-%m"),
                    "recorded_periods": enrollment.recorded_periods,
                    "present": enrollment.present_count,
                    "absent": enrollment.absent_count,
                    "approved_leave": enrollment.approved_leave_count,
                    "attendance_percentage": _percentage(
                        enrollment.present_count, enrollment.recorded_periods
                    ),
                }
            )
        return {
            "month": start.strftime("%Y-%m"),
            "timezone": "Asia/Dhaka",
            "count": len(rows),
            "results": rows,
        }
