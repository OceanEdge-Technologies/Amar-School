"""Attendance models (OCE-40 / M5.4) derived from D06 Section 5."""

from __future__ import annotations

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel

from .constants import AttendanceEventType, AttendanceStatus


class AttendancePeriod(TenantScopedModel):
    """Institution-configurable attendance period (D06 5.1)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=50)
    period_number = models.PositiveSmallIntegerField(null=True, blank=True)
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "attendance_periods"
        ordering = ["period_number", "start_time", "name"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_time__gt=models.F("start_time")),
                name="attendance_period_end_after_start",
            ),
            models.UniqueConstraint(
                fields=["institution", "name"],
                name="unique_attendance_period_name",
            ),
            models.UniqueConstraint(
                fields=["institution", "period_number"],
                condition=models.Q(period_number__isnull=False),
                name="unique_attendance_period_number",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.start_time}-{self.end_time})"


class AttendanceRecord(TenantScopedModel):
    """One student's attendance for a date and configured period (D06 5.3)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    enrollment = models.ForeignKey(
        "academic.Enrollment",
        on_delete=models.PROTECT,
        related_name="attendance_records",
    )
    attendance_date = models.DateField(db_index=True)
    period = models.ForeignKey(
        AttendancePeriod,
        on_delete=models.PROTECT,
        related_name="attendance_records",
    )
    status = models.CharField(max_length=30, choices=AttendanceStatus.choices, db_index=True)
    recorded_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="attendance_records_recorded",
    )
    recorded_at = models.DateTimeField(default=timezone.now)
    updated_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attendance_records_updated",
    )
    correction_reason = models.TextField(blank=True, default="")
    source_leave_application_id = models.UUIDField(
        null=True,
        blank=True,
        help_text="Reserved for OCE-46 approved-leave linkage; unlinked until leave exists.",
    )

    class Meta:
        db_table = "attendance_records"
        ordering = ["attendance_date", "period__period_number", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "enrollment", "attendance_date", "period"],
                name="unique_attendance_record_per_period",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "attendance_date", "period", "status"],
                name="idx_att_date_period",
            ),
            models.Index(
                fields=["institution", "enrollment", "attendance_date"],
                name="idx_att_enroll_date",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.enrollment_id} {self.attendance_date} {self.status}"

    def clean(self) -> None:
        super().clean()
        if self.enrollment_id:
            if self.enrollment.institution_id != self.institution_id:
                raise ValidationError(
                    {"enrollment": _("Enrollment belongs to a different institution.")}
                )
        if self.period_id and self.period.institution_id != self.institution_id:
            raise ValidationError({"period": _("Period belongs to a different institution.")})


class AttendanceEvent(TenantScopedModel):
    """Append-only attendance status history (D06 5.4)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attendance_record = models.ForeignKey(
        AttendanceRecord,
        on_delete=models.PROTECT,
        related_name="events",
    )
    event_type = models.CharField(
        max_length=20,
        choices=AttendanceEventType.choices,
        default=AttendanceEventType.RECORDED,
    )
    old_status = models.CharField(max_length=30, blank=True, default="")
    new_status = models.CharField(max_length=30)
    actor_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attendance_events",
    )
    reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "attendance_events"
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(
                fields=["institution", "attendance_record", "created_at"],
                name="idx_attendance_event_record",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.old_status or '-'}->{self.new_status}"
