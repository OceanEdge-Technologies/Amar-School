"""Service and scheduling tests for OCE-55 communications."""

from __future__ import annotations

import datetime
from unittest.mock import patch

import pytest
from django.utils import timezone

from apps.academic.models import Subject
from apps.common.audit.models import AuditEvent
from apps.common.notifications.models import SMSMessage
from apps.communications.constants import AbsenceSMSMode
from apps.communications.models import CommunicationDispatch, CommunicationSetting
from apps.communications.services import CommunicationService
from apps.communications.tests.conftest import auth_client
from apps.exams.models import Exam, ExamMark, ExamStatus, ExamType
from apps.leaves.models import LeaveApplicantType, LeaveApplication, LeaveStatus
from apps.reports.services import ReportService
from apps.timetables.models import TimetableAssignment
from apps.users.models import InstitutionMembership


@pytest.mark.django_db
class TestAbsenceCommunications:
    def test_absence_sends_once_and_is_idempotent(
        self, institution, student, guardian, attendance_absent
    ):
        student["profile"].contact_phone = "+8801811119999"
        student["profile"].save(update_fields=["contact_phone"])
        sent_first = CommunicationService.dispatch_absence(institution, datetime.date(2026, 1, 5))
        sent_second = CommunicationService.dispatch_absence(institution, datetime.date(2026, 1, 5))

        assert sent_first >= 1
        assert sent_second == 0
        sms = SMSMessage.all_objects.get(institution=institution)
        assert sms.recipient_phone == guardian.phone_number
        assert sms.recipient_phone != student["user"].phone_number
        assert "8801811119999" not in (sms.idempotency_key or "")
        assert (
            CommunicationDispatch.all_objects.get(
                institution=institution, event_type="ABSENCE", event_key="2026-01-05"
            ).status
            == "COMPLETED"
        )
        assert AuditEvent.all_objects.filter(
            institution=institution, action_code="communication.absence.batch_completed"
        ).exists()

    def test_approved_leave_suppresses_absence(
        self, institution, student, guardian, attendance_absent
    ):
        membership = InstitutionMembership.all_objects.get(
            institution=institution, user=student["user"], role="STUDENT"
        )
        LeaveApplication.all_objects.create(
            institution=institution,
            applicant_membership=membership,
            applicant_type=LeaveApplicantType.STUDENT,
            student_profile=student["profile"],
            start_date=datetime.date(2026, 1, 5),
            end_date=datetime.date(2026, 1, 5),
            reason="Medical",
            status=LeaveStatus.APPROVED,
        )
        sent = CommunicationService.dispatch_absence(institution, datetime.date(2026, 1, 5))
        assert sent == 0
        assert SMSMessage.all_objects.filter(institution=institution).count() == 0

    def test_fixed_mode_dueness(self, institution, head_teacher):
        setting = CommunicationSetting.all_objects.get_or_create(institution=institution)[0]
        setting.absence_sms_mode = AbsenceSMSMode.FIXED_20
        setting.save(update_fields=["absence_sms_mode"])
        now = timezone.localtime().replace(hour=19, minute=59)
        assert not CommunicationService.absence_is_due(institution, now)
        assert CommunicationService.absence_is_due(institution, now.replace(hour=20, minute=0))

    def test_monthly_report_dispatch_and_audit(
        self, institution, student, guardian, academic_year, class_ten
    ):
        row = {
            "student_profile_id": str(student["profile"].id),
            "student_id": "COMM-ST-1",
            "student_user_id": student["user"].id,
            "student_name": "Comm Student",
            "class_name": "Class 10",
            "month": "2026-01",
            "recorded_periods": 20,
            "present": 18,
            "absent": 1,
            "approved_leave": 1,
            "attendance_percentage": 90.0,
        }
        with patch.object(
            ReportService,
            "monthly_attendance",
            return_value={"month": "2026-01", "results": [row]},
        ):
            sent = CommunicationService.dispatch_monthly(institution, "2026-01")

        assert sent >= 1
        assert AuditEvent.all_objects.filter(
            institution=institution,
            action_code="communication.monthly_report.batch_completed",
        ).exists()

    def test_result_dispatch_and_audit(
        self, institution, student, guardian, academic_year, class_ten, head_teacher
    ):
        subject = Subject.objects.create(institution=institution, name="Math", code="CM")
        exam_type = ExamType.objects.create(
            institution=institution, name="Final", requires_head_teacher_approval=False
        )
        membership = InstitutionMembership.all_objects.get(
            institution=institution, user=head_teacher
        )
        exam = Exam.all_objects.create(
            institution=institution,
            academic_year=academic_year,
            exam_type=exam_type,
            academic_class=class_ten,
            subject=subject,
            title="Final Exam",
            exam_date=datetime.date(2026, 1, 10),
            maximum_marks=100,
            created_by_membership=membership,
            status=ExamStatus.PUBLISHED,
            published_at=timezone.now(),
        )
        ExamMark.all_objects.create(
            institution=institution,
            exam=exam,
            enrollment=student["enrollment"],
            marks_obtained=80,
            percentage=80,
            entry_status="ENTERED",
            entered_by_membership=membership,
        )
        sent = CommunicationService.dispatch_result(exam)
        assert sent >= 1
        assert AuditEvent.all_objects.filter(
            institution=institution, action_code="communication.result.batch_completed"
        ).exists()

    def test_last_period_mode_becomes_due_after_scheduled_period(
        self, institution, head_teacher, academic_year, class_ten, period, student
    ):
        setting = CommunicationSetting.all_objects.get_or_create(institution=institution)[0]
        setting.absence_sms_mode = AbsenceSMSMode.LAST_PERIOD_PLUS_15
        setting.save(update_fields=["absence_sms_mode"])

        subject = Subject.objects.create(institution=institution, name="Science", code="SCI")
        membership = InstitutionMembership.all_objects.get(
            institution=institution, user=head_teacher
        )
        TimetableAssignment.all_objects.create(
            institution=institution,
            academic_year=academic_year,
            academic_class=class_ten,
            subject=subject,
            teacher_membership=membership,
            period=period,
            weekday=0,
        )
        attendance_date = datetime.date(2026, 1, 5)  # Monday
        end = datetime.datetime.combine(attendance_date, period.end_time)
        end = timezone.make_aware(end, timezone.get_current_timezone())
        assert not CommunicationService.absence_is_due(
            institution, end + datetime.timedelta(minutes=14)
        )
        assert CommunicationService.absence_is_due(
            institution, end + datetime.timedelta(minutes=15)
        )

    def test_settings_api_requires_auth_and_updates_mode(self, institution, head_teacher):
        client = auth_client(head_teacher, institution)
        response = client.get("/api/v1/communications/settings/")
        assert response.status_code == 200
        assert response.json()["absence_sms_mode"] == AbsenceSMSMode.FIXED_20

        updated = client.patch(
            "/api/v1/communications/settings/",
            {"absence_sms_mode": AbsenceSMSMode.LAST_PERIOD_PLUS_15},
            format="json",
        )
        assert updated.status_code == 200
        assert updated.json()["absence_sms_mode"] == AbsenceSMSMode.LAST_PERIOD_PLUS_15
