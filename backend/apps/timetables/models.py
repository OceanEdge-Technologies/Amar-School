"""Timetable models (OCE-57 / M5.21) derived from D06 Section 5.2."""

from __future__ import annotations

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel


class Weekday(models.IntegerChoices):
    """ISO weekday numbering: Monday=0 … Sunday=6 (D73)."""

    MONDAY = 0, _("Monday")
    TUESDAY = 1, _("Tuesday")
    WEDNESDAY = 2, _("Wednesday")
    THURSDAY = 3, _("Thursday")
    FRIDAY = 4, _("Friday")
    SATURDAY = 5, _("Saturday")
    SUNDAY = 6, _("Sunday")


class TimetableAssignment(TenantScopedModel):
    """One class/subject/teacher allocation to a weekday and period (D06 5.2)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    academic_year = models.ForeignKey(
        "academic.AcademicYear", on_delete=models.PROTECT, related_name="timetable_assignments"
    )
    academic_class = models.ForeignKey(
        "academic.AcademicClass",
        on_delete=models.PROTECT,
        related_name="timetable_assignments",
        db_column="class_id",
    )
    subject = models.ForeignKey(
        "academic.Subject", on_delete=models.PROTECT, related_name="timetable_assignments"
    )
    teacher_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="timetable_assignments",
    )
    period = models.ForeignKey(
        "attendance.AttendancePeriod",
        on_delete=models.PROTECT,
        related_name="timetable_assignments",
    )
    weekday = models.PositiveSmallIntegerField(choices=Weekday.choices, db_index=True)
    effective_from = models.DateField(null=True, blank=True)
    effective_to = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "timetable_assignments"
        ordering = ["weekday", "period__period_number", "period__start_time"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(weekday__gte=0, weekday__lte=6),
                name="timetable_weekday_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(effective_to__isnull=True)
                | models.Q(effective_from__isnull=True)
                | models.Q(effective_to__gte=models.F("effective_from")),
                name="timetable_effective_range_valid",
            ),
            models.UniqueConstraint(
                fields=["institution", "academic_year", "academic_class", "weekday", "period"],
                name="unique_class_timetable_slot",
            ),
            models.UniqueConstraint(
                fields=["institution", "academic_year", "teacher_membership", "weekday", "period"],
                name="unique_teacher_timetable_slot",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "academic_year", "academic_class", "weekday"],
                name="idx_tt_inst_year_class_wd",
            ),
            models.Index(
                fields=["institution", "teacher_membership", "weekday"],
                name="idx_tt_inst_teacher_wd",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.academic_class_id} {self.weekday} {self.period_id}"

    def clean(self) -> None:
        super().clean()
        if self.academic_year_id and self.academic_year.institution_id != self.institution_id:
            raise ValidationError(
                {"academic_year": _("Academic year belongs to a different institution.")}
            )
        if self.academic_class_id and self.academic_class.institution_id != self.institution_id:
            raise ValidationError(
                {"academic_class": _("Class belongs to a different institution.")}
            )
        if self.subject_id and self.subject.institution_id != self.institution_id:
            raise ValidationError({"subject": _("Subject belongs to a different institution.")})
        if (
            self.teacher_membership_id
            and self.teacher_membership.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"teacher_membership": _("Membership belongs to a different institution.")}
            )
        if self.period_id and self.period.institution_id != self.institution_id:
            raise ValidationError({"period": _("Period belongs to a different institution.")})
