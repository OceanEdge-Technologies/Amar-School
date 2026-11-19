"""Guardian communication business services (OCE-55)."""

from __future__ import annotations

import datetime
from typing import Any

from django.utils import timezone

from apps.attendance.constants import AttendanceStatus
from apps.attendance.models import AttendanceRecord
from apps.common.audit.services import record_audit_event
from apps.common.notifications.models import (
    DeliveryStatus,
    NotificationChannel,
    NotificationDelivery,
    SMSPurpose,
)
from apps.common.notifications.services import SMSService
from apps.exams.models import Exam, ExamMark, ExamStatus
from apps.institutions.models import Institution
from apps.leaves.models import LeaveApplicantType, LeaveApplication, LeaveStatus
from apps.reports.services import ReportService
from apps.students.models import StudentProfile
from apps.subscriptions.constants import EntitlementCode
from apps.timetables.models import TimetableAssignment
from apps.users.models import StudentGuardian
from apps.users.permissions import has_plan_entitlement
from apps.users.services import resolve_guardian_recipients

from .constants import AbsenceSMSMode, CommunicationEventType, DispatchStatus
from .models import CommunicationDispatch, CommunicationSetting
from .templates import email_subject, render


class CommunicationService:
    """Business rules and delivery orchestration for guardian communications."""

    @staticmethod
    def get_setting(institution: Institution) -> CommunicationSetting:
        setting, _ = CommunicationSetting.all_objects.get_or_create(
            institution=institution,
            defaults={"absence_sms_mode": AbsenceSMSMode.FIXED_20},
        )
        return setting

    @staticmethod
    def last_period_end(
        institution: Institution, attendance_date: datetime.date
    ) -> datetime.datetime | None:
        """Return the institution's last scheduled period end for that weekday."""
        assignment = (
            TimetableAssignment.all_objects.filter(
                institution=institution,
                weekday=attendance_date.weekday(),
            )
            .filter(models_q_effective(attendance_date))
            .filter(models_q_effective_end(attendance_date))
            .select_related("period")
            .order_by("-period__end_time")
            .first()
        )
        if not assignment:
            return None
        naive = datetime.datetime.combine(attendance_date, assignment.period.end_time)
        return timezone.make_aware(naive, timezone.get_current_timezone())

    @classmethod
    def absence_is_due(cls, institution: Institution, now: datetime.datetime) -> bool:
        setting = cls.get_setting(institution)
        if setting.absence_sms_mode == AbsenceSMSMode.FIXED_20:
            return now.hour >= 20
        end = cls.last_period_end(institution, now.date())
        if end is None:
            return False
        return now >= end + datetime.timedelta(minutes=15)

    @classmethod
    def dispatch_absence(cls, institution: Institution, attendance_date: datetime.date) -> int:
        """Send Premium absence SMS/email for one date. Idempotent per guardian/event."""
        if not has_plan_entitlement(institution, EntitlementCode.IMMEDIATE_ABSENCE_SMS):
            return 0

        event_key = attendance_date.isoformat()
        dispatch, created = CommunicationDispatch.all_objects.get_or_create(
            institution=institution,
            event_type=CommunicationEventType.ABSENCE,
            event_key=event_key,
            defaults={"status": DispatchStatus.PROCESSING},
        )
        if not created and dispatch.status == DispatchStatus.COMPLETED:
            return 0

        records = list(
            AttendanceRecord.all_objects.filter(
                institution=institution,
                attendance_date=attendance_date,
                status=AttendanceStatus.ABSENT,
            ).select_related("enrollment__student", "enrollment__class_grade")
        )
        if not records:
            cls._complete(dispatch, {"sent": 0, "skipped": 0, "failed": 0})
            return 0

        student_ids = {record.enrollment.student_id for record in records}
        profiles = {
            profile.user_id: profile
            for profile in StudentProfile.all_objects.filter(
                institution=institution, user_id__in=student_ids
            )
        }
        approved_leave_users = set(
            LeaveApplication.all_objects.filter(
                institution=institution,
                status=LeaveStatus.APPROVED,
                applicant_type=LeaveApplicantType.STUDENT,
                start_date__lte=attendance_date,
                end_date__gte=attendance_date,
                student_profile__isnull=False,
            ).values_list("student_profile__user_id", flat=True)
        )
        approved_leave_attendance = set(
            AttendanceRecord.all_objects.filter(
                institution=institution,
                attendance_date=attendance_date,
                status=AttendanceStatus.APPROVED_LEAVE,
            ).values_list("enrollment__student_id", flat=True)
        )

        sent = skipped = failed = 0
        for record in records:
            student_id = record.enrollment.student_id
            if student_id in approved_leave_users or student_id in approved_leave_attendance:
                skipped += 1
                continue
            profile = profiles.get(student_id)
            context = {
                "student_name": profile.display_name if profile else record.enrollment.student.name,
                "attendance_date": attendance_date.isoformat(),
                "class_name": record.enrollment.class_grade.name,
                "institution_name": institution.name,
            }
            sms_count, email_count, failures = cls._notify_guardians(
                institution=institution,
                student_user_id=student_id,
                event_type=CommunicationEventType.ABSENCE,
                event_key=event_key,
                template_key="absence",
                context=context,
                sms_purpose=SMSPurpose.ATTENDANCE_ALERT,
            )
            sent += sms_count + email_count
            failed += failures
            if sms_count + email_count == 0:
                skipped += 1

        cls._complete(dispatch, {"sent": sent, "skipped": skipped, "failed": failed})
        record_audit_event(
            action_code="communication.absence.batch_completed",
            entity_type="communication_dispatch",
            entity_id=str(dispatch.id),
            institution=institution,
            after_data={"date": event_key, "sent": sent, "skipped": skipped, "failed": failed},
        )
        return sent

    @classmethod
    def dispatch_monthly(cls, institution: Institution, month: str) -> int:
        """Send previous-month report SMS/email for every active enrolled student."""
        if not has_plan_entitlement(institution, EntitlementCode.MONTHLY_ATTENDANCE_REPORT):
            return 0

        dispatch, created = CommunicationDispatch.all_objects.get_or_create(
            institution=institution,
            event_type=CommunicationEventType.MONTHLY_ATTENDANCE,
            event_key=month,
            defaults={"status": DispatchStatus.PROCESSING},
        )
        if not created and dispatch.status == DispatchStatus.COMPLETED:
            return 0

        report = ReportService.monthly_attendance(institution, month=month)
        sent = skipped = failed = 0
        for row in report["results"]:
            student_id = row["student_user_id"]
            context = {
                "student_name": row["student_name"],
                "student_id": row["student_id"],
                "class_name": row["class_name"],
                "month": report["month"],
                "recorded_periods": row["recorded_periods"],
                "present": row["present"],
                "absent": row["absent"],
                "approved_leave": row["approved_leave"],
                "attendance_percentage": row["attendance_percentage"],
                "institution_name": institution.name,
            }
            sms_count, email_count, failures = cls._notify_guardians(
                institution=institution,
                student_user_id=student_id,
                event_type=CommunicationEventType.MONTHLY_ATTENDANCE,
                event_key=month,
                template_key="monthly_attendance",
                context=context,
                sms_purpose=SMSPurpose.ATTENDANCE_ALERT,
            )
            sent += sms_count + email_count
            failed += failures
            if sms_count + email_count == 0:
                skipped += 1

        cls._complete(dispatch, {"sent": sent, "skipped": skipped, "failed": failed})
        record_audit_event(
            action_code="communication.monthly_report.batch_completed",
            entity_type="communication_dispatch",
            entity_id=str(dispatch.id),
            institution=institution,
            after_data={"month": month, "sent": sent, "skipped": skipped, "failed": failed},
        )
        return sent

    @classmethod
    def dispatch_result(cls, exam: Exam) -> int:
        """Send result SMS/email after publication, exactly once per guardian/exam."""
        if exam.status != ExamStatus.PUBLISHED:
            return 0
        if not has_plan_entitlement(exam.institution, EntitlementCode.RESULT_SMS):
            return 0

        event_key = str(exam.id)
        dispatch, created = CommunicationDispatch.all_objects.get_or_create(
            institution=exam.institution,
            event_type=CommunicationEventType.RESULT,
            event_key=event_key,
            defaults={"status": DispatchStatus.PROCESSING},
        )
        if not created and dispatch.status == DispatchStatus.COMPLETED:
            return 0

        marks = list(
            ExamMark.all_objects.filter(exam=exam)
            .select_related("enrollment__student")
            .exclude(percentage__isnull=True)
        )
        student_ids = {mark.enrollment.student_id for mark in marks}
        profiles = {
            profile.user_id: profile
            for profile in StudentProfile.all_objects.filter(
                institution=exam.institution, user_id__in=student_ids
            )
        }
        sent = skipped = failed = 0
        for mark in marks:
            student_id = mark.enrollment.student_id
            profile = profiles.get(student_id)
            context = {
                "student_name": profile.display_name if profile else mark.enrollment.student.name,
                "exam_name": exam.title,
                "percentage": mark.percentage,
                "institution_name": exam.institution.name,
            }
            sms_count, email_count, failures = cls._notify_guardians(
                institution=exam.institution,
                student_user_id=student_id,
                event_type=CommunicationEventType.RESULT,
                event_key=event_key,
                template_key="result",
                context=context,
                sms_purpose=SMSPurpose.RESULT_NOTICE,
            )
            sent += sms_count + email_count
            failed += failures
            if sms_count + email_count == 0:
                skipped += 1

        cls._complete(dispatch, {"sent": sent, "skipped": skipped, "failed": failed})
        record_audit_event(
            action_code="communication.result.batch_completed",
            entity_type="communication_dispatch",
            entity_id=str(dispatch.id),
            institution=exam.institution,
            after_data={
                "exam_id": str(exam.id),
                "sent": sent,
                "skipped": skipped,
                "failed": failed,
            },
        )
        return sent

    @classmethod
    def _notify_guardians(
        cls,
        *,
        institution: Institution,
        student_user_id: int,
        event_type: str,
        event_key: str,
        template_key: str,
        context: dict[str, Any],
        sms_purpose: str,
    ) -> tuple[int, int, int]:
        """Send SMS and email without changing the unresolved student_phone rule."""
        sms_count = email_count = failed = 0
        try:
            recipients = resolve_guardian_recipients(
                institution.id, student_user_id, only_sms_eligible=True, primary_only=False
            )
        except Exception:
            recipients = []

        for recipient in recipients:
            idempotency_key = (
                f"comm:{event_type}:{institution.id}:{event_key}:"
                f"{student_user_id}:{recipient.guardian_id}"
            )
            try:
                body = render(template_key, "bn", context)
                SMSService.send_single_sms(
                    recipient_phone=recipient.phone_number,
                    message_text=body,
                    purpose=sms_purpose,
                    institution=institution,
                    idempotency_key=idempotency_key,
                    is_async=True,
                )
                sms_count += 1
            except Exception:
                failed += 1

        email_rows = (
            StudentGuardian.all_objects.filter(
                institution=institution,
                student_id=student_user_id,
                guardian__is_active=True,
            )
            .exclude(guardian__email="")
            .select_related("guardian")
        )
        for link in email_rows:
            email = link.guardian.email.strip()
            if not email:
                continue
            idempotency_key = (
                f"comm-email:{event_type}:{institution.id}:{event_key}:"
                f"{student_user_id}:{link.guardian_id}"
            )
            if NotificationDelivery.all_objects.filter(
                institution=institution, idempotency_key=idempotency_key
            ).exists():
                continue
            try:
                body = render(template_key, "bn", context)
                delivery = NotificationDelivery.all_objects.create(
                    institution=institution,
                    channel=NotificationChannel.EMAIL,
                    recipient_user=None,
                    recipient_target=email,
                    title=email_subject(template_key, "bn"),
                    body=body,
                    status=DeliveryStatus.PENDING,
                    metadata={"event_type": event_type, "draft_copy": True},
                    idempotency_key=idempotency_key,
                )
                from apps.common.notifications.tasks import dispatch_email_task

                dispatch_email_task.apply_async(
                    kwargs={
                        "delivery_id": str(delivery.id),
                        "institution_id": institution.id,
                    },
                    queue="notifications",
                )
                email_count += 1
            except Exception:
                failed += 1
        return sms_count, email_count, failed

    @staticmethod
    def _complete(dispatch: CommunicationDispatch, metadata: dict) -> None:
        dispatch.status = DispatchStatus.COMPLETED
        dispatch.processed_at = timezone.now()
        dispatch.metadata = metadata
        dispatch.save(update_fields=["status", "processed_at", "metadata", "updated_at"])


def models_q_effective(attendance_date: datetime.date):
    """Effective-date start filter for timetable assignments."""
    from django.db.models import Q

    return Q(effective_from__isnull=True) | Q(effective_from__lte=attendance_date)


def models_q_effective_end(attendance_date: datetime.date):
    """Effective-date end filter for timetable assignments."""
    from django.db.models import Q

    return Q(effective_to__isnull=True) | Q(effective_to__gte=attendance_date)
