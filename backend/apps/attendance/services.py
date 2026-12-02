"""Attendance domain services (OCE-40 / M5.4)."""

from __future__ import annotations

import datetime
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Q, QuerySet
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, Enrollment, Holiday
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, User, UserRole

from .constants import AttendanceEventType, AttendanceStatus
from .models import AttendanceEvent, AttendancePeriod, AttendanceRecord

RECORD_ROLES = (UserRole.TEACHER, UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)
LEADERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)

# Sentinel so callers can clear period_number by sending null while omitting the
# field entirely leaves it unchanged.
_PERIOD_NUMBER_UNSET = object()


def _record_payload(record: AttendanceRecord) -> dict[str, Any]:
    return {
        "enrollment_id": str(record.enrollment_id),
        "attendance_date": record.attendance_date.isoformat(),
        "period_id": str(record.period_id),
        "status": record.status,
    }


class AttendanceService:
    # ------------------------------------------------------------------
    # Periods
    # ------------------------------------------------------------------

    @classmethod
    def periods_queryset(cls, institution: Institution) -> QuerySet[AttendancePeriod]:
        return AttendancePeriod.all_objects.filter(institution=institution)

    @classmethod
    @transaction.atomic
    def create_period(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        name: str,
        start_time,
        end_time,
        period_number: int | None = None,
        is_active: bool = True,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> AttendancePeriod:
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can configure attendance periods.")
        period = AttendancePeriod(
            institution=institution,
            name=(name or "").strip(),
            start_time=start_time,
            end_time=end_time,
            period_number=period_number,
            is_active=is_active,
        )
        period.full_clean()
        period.save()
        record_audit_event(
            action_code="attendance.period.created",
            entity_type="attendance_period",
            entity_id=str(period.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={"name": period.name, "period_number": period.period_number},
        )
        return period

    @classmethod
    @transaction.atomic
    def update_period(
        cls,
        period: AttendancePeriod,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        name: str | None = None,
        start_time=None,
        end_time=None,
        period_number: Any = _PERIOD_NUMBER_UNSET,
        is_active: bool | None = None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> AttendancePeriod:
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can configure attendance periods.")
        before = {"name": period.name, "is_active": period.is_active}
        if name is not None:
            period.name = name.strip()
        if start_time is not None:
            period.start_time = start_time
        if end_time is not None:
            period.end_time = end_time
        if period_number is not _PERIOD_NUMBER_UNSET:
            period.period_number = period_number
        if is_active is not None:
            period.is_active = is_active
        period.full_clean()
        period.save()
        record_audit_event(
            action_code="attendance.period.updated",
            entity_type="attendance_period",
            entity_id=str(period.id),
            institution_id=period.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data={"name": period.name, "is_active": period.is_active},
        )
        return period

    @classmethod
    @transaction.atomic
    def delete_period(
        cls,
        period: AttendancePeriod,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> None:
        """Delete an unused attendance period.

        Periods are shared by timetable and attendance, so deletion is only
        allowed when nothing references them. Referenced periods must be
        deactivated instead of deleted so history stays intact.
        """
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can configure attendance periods.")

        if period.timetable_assignments.exists():
            raise ValidationError(
                {
                    "period": _(
                        "This period is used in timetable entries. Remove those entries "
                        "or deactivate the period instead of deleting it."
                    )
                }
            )
        if period.attendance_records.exists():
            raise ValidationError(
                {
                    "period": _(
                        "This period has attendance records. Deactivate it instead "
                        "of deleting it."
                    )
                }
            )

        before = {
            "name": period.name,
            "period_number": period.period_number,
            "start_time": period.start_time.isoformat(),
            "end_time": period.end_time.isoformat(),
            "is_active": period.is_active,
        }
        period.delete()
        record_audit_event(
            action_code="attendance.period.deleted",
            entity_type="attendance_period",
            entity_id=str(period.id),
            institution_id=period.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
        )

    # ------------------------------------------------------------------
    # Recording
    # ------------------------------------------------------------------

    @classmethod
    def _validate_school_day(
        cls, institution: Institution, academic_class: AcademicClass, attendance_date
    ) -> None:
        holiday = Holiday.all_objects.filter(
            institution=institution,
            start_date__lte=attendance_date,
            end_date__gte=attendance_date,
        ).exists()
        if holiday:
            raise ValidationError(
                {"attendance_date": _("Attendance cannot be recorded on a holiday.")}
            )
        year = academic_class.academic_year
        if year and not (year.start_date <= attendance_date <= year.end_date):
            raise ValidationError(
                {"attendance_date": _("Date falls outside the class academic year.")}
            )

    @classmethod
    @transaction.atomic
    def bulk_record(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        attendance_date: datetime.date,
        class_id,
        period_id,
        records: list[dict],
        correction_reason: str = "",
        request_id: str = "",
        ip_address: str | None = None,
    ) -> dict[str, int]:
        if actor_membership.role not in RECORD_ROLES:
            raise PermissionDenied("This role cannot record attendance.")

        academic_class = AcademicClass.all_objects.filter(
            institution=institution, id=class_id
        ).first()
        if academic_class is None or not academic_class.is_active:
            raise ValidationError(
                {"class_id": _("Active class does not exist in this institution.")}
            )

        period = AttendancePeriod.all_objects.filter(institution=institution, id=period_id).first()
        if period is None or not period.is_active:
            raise ValidationError({"period_id": _("Active attendance period not found.")})

        cls._validate_school_day(institution, academic_class, attendance_date)

        if not records:
            raise ValidationError({"records": _("At least one attendance record is required.")})

        seen: set[str] = set()
        normalized: list[tuple[Enrollment, str]] = []
        for row in records:
            enrollment_id = str(row.get("enrollment_id", ""))
            status_value = row.get("status")
            if enrollment_id in seen:
                raise ValidationError(
                    {"records": _("Duplicate enrollment in attendance submission.")}
                )
            seen.add(enrollment_id)
            if status_value not in AttendanceStatus.values:
                raise ValidationError({"records": _("Unsupported attendance status.")})
            enrollment = (
                Enrollment.all_objects.filter(
                    institution=institution,
                    id=enrollment_id,
                    class_grade=academic_class,
                )
                .select_related("student", "academic_year", "class_grade")
                .first()
            )
            if enrollment is None:
                raise ValidationError({"records": _("Enrollment does not belong to this class.")})
            normalized.append((enrollment, status_value))

        existing = {
            (record.enrollment_id, record.period_id): record
            for record in AttendanceRecord.all_objects.select_for_update().filter(
                institution=institution,
                attendance_date=attendance_date,
                period=period,
                enrollment_id__in=[enrollment.id for enrollment, _ in normalized],
            )
        }

        created = updated = unchanged = 0
        for enrollment, status_value in normalized:
            record = existing.get((enrollment.id, period.id))
            if record is None:
                if enrollment.status != EnrollmentStatus.ACTIVE:
                    raise ValidationError(
                        {"records": _("Only active enrollments can receive attendance.")}
                    )
                if not (
                    enrollment.academic_year.start_date
                    <= attendance_date
                    <= enrollment.academic_year.end_date
                ):
                    raise ValidationError(
                        {"attendance_date": _("Date falls outside the student's academic year.")}
                    )
                record = AttendanceRecord.all_objects.create(
                    institution=institution,
                    enrollment=enrollment,
                    attendance_date=attendance_date,
                    period=period,
                    status=status_value,
                    recorded_by_membership=actor_membership,
                    source_leave_application_id=None,
                )
                AttendanceEvent.all_objects.create(
                    institution=institution,
                    attendance_record=record,
                    event_type=AttendanceEventType.RECORDED,
                    old_status="",
                    new_status=status_value,
                    actor_membership=actor_membership,
                    reason=correction_reason,
                )
                created += 1
                continue

            if record.status == status_value:
                unchanged += 1
                continue

            old_status = record.status
            record.status = status_value
            record.updated_by_membership = actor_membership
            record.correction_reason = correction_reason
            record.save(
                update_fields=["status", "updated_by_membership", "correction_reason", "updated_at"]
            )
            AttendanceEvent.all_objects.create(
                institution=institution,
                attendance_record=record,
                event_type=AttendanceEventType.CORRECTED,
                old_status=old_status,
                new_status=status_value,
                actor_membership=actor_membership,
                reason=correction_reason,
            )
            updated += 1

        record_audit_event(
            action_code="attendance.bulk_recorded",
            entity_type="attendance",
            entity_id=f"{academic_class.id}:{period.id}:{attendance_date.isoformat()}",
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "class_id": str(academic_class.id),
                "period_id": str(period.id),
                "attendance_date": attendance_date.isoformat(),
                "created": created,
                "updated": updated,
                "unchanged": unchanged,
            },
        )
        return {"created": created, "updated": updated, "unchanged": unchanged, "rejected": 0}

    @classmethod
    @transaction.atomic
    def correct_record(
        cls,
        record: AttendanceRecord,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        status_value: str,
        correction_reason: str = "",
        request_id: str = "",
        ip_address: str | None = None,
    ) -> AttendanceRecord:
        if actor_membership.role not in RECORD_ROLES:
            raise PermissionDenied("This role cannot correct attendance.")
        if status_value not in AttendanceStatus.values:
            raise ValidationError({"status": _("Unsupported attendance status.")})
        if record.status == status_value:
            return record

        old_status = record.status
        record.status = status_value
        record.updated_by_membership = actor_membership
        record.correction_reason = correction_reason
        record.save(
            update_fields=["status", "updated_by_membership", "correction_reason", "updated_at"]
        )
        AttendanceEvent.all_objects.create(
            institution_id=record.institution_id,
            attendance_record=record,
            event_type=AttendanceEventType.CORRECTED,
            old_status=old_status,
            new_status=status_value,
            actor_membership=actor_membership,
            reason=correction_reason,
        )
        record_audit_event(
            action_code="attendance.corrected",
            entity_type="attendance_record",
            entity_id=str(record.id),
            institution_id=record.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data={"status": old_status},
            after_data={"status": status_value, "reason": correction_reason},
        )
        return record

    # ------------------------------------------------------------------
    # Queries and summaries
    # ------------------------------------------------------------------

    @classmethod
    def scoped_queryset(
        cls,
        institution: Institution,
        user: User,
        membership: InstitutionMembership,
    ) -> QuerySet[AttendanceRecord]:
        queryset = AttendanceRecord.all_objects.filter(institution=institution).select_related(
            "enrollment__student",
            "enrollment__class_grade",
            "period",
        )
        if membership.role == UserRole.STUDENT:
            queryset = queryset.filter(enrollment__student=user)
        return queryset

    @classmethod
    def summary(
        cls,
        institution: Institution,
        *,
        class_id=None,
        date_from: datetime.date | None = None,
        date_to: datetime.date | None = None,
        student_user: User | None = None,
    ) -> dict[str, Any]:
        queryset = AttendanceRecord.all_objects.filter(institution=institution)
        if class_id:
            queryset = queryset.filter(enrollment__class_grade_id=class_id)
        if date_from:
            queryset = queryset.filter(attendance_date__gte=date_from)
        if date_to:
            queryset = queryset.filter(attendance_date__lte=date_to)
        if student_user is not None:
            queryset = queryset.filter(enrollment__student=student_user)

        rows = (
            queryset.values(
                "enrollment_id",
                "enrollment__student_id",
                "enrollment__student__name",
                "enrollment__class_grade__name",
            )
            .annotate(
                present=Count("id", filter=Q(status=AttendanceStatus.PRESENT)),
                absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
                approved_leave=Count("id", filter=Q(status=AttendanceStatus.APPROVED_LEAVE)),
                total=Count("id"),
            )
            .order_by("enrollment__student__name")
        )
        results = []
        for row in rows:
            total = row["total"]
            results.append(
                {
                    "enrollment_id": str(row["enrollment_id"]),
                    "student_id": row["enrollment__student_id"],
                    "student_name": row["enrollment__student__name"],
                    "class_name": row["enrollment__class_grade__name"],
                    "present": row["present"],
                    "absent": row["absent"],
                    "approved_leave": row["approved_leave"],
                    "total": total,
                    "attendance_percentage": round((row["present"] / total) * 100, 2)
                    if total
                    else 0.0,
                }
            )
        return {
            "count": len(results),
            "from": date_from.isoformat() if date_from else None,
            "to": date_to.isoformat() if date_to else None,
            "results": results,
        }

    @classmethod
    def today_school_date(cls) -> datetime.date:
        return timezone.localdate()
