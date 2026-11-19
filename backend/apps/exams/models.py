"""Exam setup models (OCE-41 / M5.5) derived from D06 Section 7."""

from __future__ import annotations

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel


class ExamStatus(models.TextChoices):
    """Lifecycle reserved for OCE-42; OCE-41 creates drafts only."""

    DRAFT = "DRAFT", _("Draft")
    SUBMITTED = "SUBMITTED", _("Submitted")
    APPROVED = "APPROVED", _("Approved")
    REJECTED = "REJECTED", _("Rejected")
    PUBLISHED = "PUBLISHED", _("Published")


class ExamType(TenantScopedModel):
    """Institution-configured exam type and approval requirement (D06 7.1)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100)
    requires_head_teacher_approval = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "exam_types"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "name"],
                name="unique_exam_type_name",
            ),
        ]

    def __str__(self) -> str:
        return self.name


class Exam(TenantScopedModel):
    """Exam/assessment definition and academic scope (D06 7.2)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    academic_year = models.ForeignKey(
        "academic.AcademicYear",
        on_delete=models.PROTECT,
        related_name="exams",
    )
    exam_type = models.ForeignKey(ExamType, on_delete=models.PROTECT, related_name="exams")
    academic_class = models.ForeignKey(
        "academic.AcademicClass",
        on_delete=models.PROTECT,
        related_name="exams",
        db_column="class_id",
    )
    subject = models.ForeignKey("academic.Subject", on_delete=models.PROTECT, related_name="exams")
    title = models.CharField(max_length=200)
    exam_date = models.DateField(null=True, blank=True, db_index=True)
    maximum_marks = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    created_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="created_exams",
    )
    status = models.CharField(
        max_length=30,
        choices=ExamStatus.choices,
        default=ExamStatus.DRAFT,
        db_index=True,
    )
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "exams"
        ordering = ["-exam_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=[
                    "institution",
                    "academic_year",
                    "academic_class",
                    "subject",
                    "exam_type",
                    "title",
                ],
                name="unique_exam_definition",
            ),
            models.CheckConstraint(
                condition=models.Q(maximum_marks__isnull=True) | models.Q(maximum_marks__gt=0),
                name="exam_maximum_marks_positive",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "academic_year", "academic_class", "exam_date"],
                name="idx_exam_inst_year_class_date",
            ),
            models.Index(
                fields=["institution", "status", "created_at"],
                name="idx_exam_inst_status_created",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.academic_class_id})"

    def clean(self) -> None:
        super().clean()
        if self.academic_year_id and self.academic_year.institution_id != self.institution_id:
            raise ValidationError(
                {"academic_year": _("Academic year belongs to a different institution.")}
            )
        if self.exam_type_id and self.exam_type.institution_id != self.institution_id:
            raise ValidationError({"exam_type": _("Exam type belongs to a different institution.")})
        if self.academic_class_id and self.academic_class.institution_id != self.institution_id:
            raise ValidationError(
                {"academic_class": _("Class belongs to a different institution.")}
            )
        if self.subject_id and self.subject.institution_id != self.institution_id:
            raise ValidationError({"subject": _("Subject belongs to a different institution.")})
        if (
            self.created_by_membership_id
            and self.created_by_membership.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"created_by_membership": _("Membership belongs to a different institution.")}
            )


class ExamMarkEntryStatus(models.TextChoices):
    ENTERED = "ENTERED", _("Entered")
    ABSENT = "ABSENT", _("Absent")
    NOT_ENTERED = "NOT_ENTERED", _("Not Entered")


class ExamMark(TenantScopedModel):
    """Marks for one enrollment in one exam (D06 7.3, DEC-06)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    exam = models.ForeignKey(Exam, on_delete=models.PROTECT, related_name="marks")
    enrollment = models.ForeignKey(
        "academic.Enrollment",
        on_delete=models.PROTECT,
        related_name="exam_marks",
    )
    marks_obtained = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    percentage = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    entry_status = models.CharField(
        max_length=20,
        choices=ExamMarkEntryStatus.choices,
        default=ExamMarkEntryStatus.NOT_ENTERED,
    )
    entered_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="entered_exam_marks",
    )
    entered_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "exam_marks"
        ordering = ["enrollment__roll_number", "enrollment__student__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "exam", "enrollment"],
                name="unique_exam_mark_per_enrollment",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(entry_status="ENTERED", marks_obtained__isnull=False)
                    | models.Q(
                        entry_status__in=["ABSENT", "NOT_ENTERED"],
                        marks_obtained__isnull=True,
                    )
                ),
                name="exam_mark_entry_consistency",
            ),
            models.CheckConstraint(
                condition=models.Q(marks_obtained__isnull=True) | models.Q(marks_obtained__gte=0),
                name="exam_mark_non_negative",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.exam_id}:{self.enrollment_id} {self.entry_status}"

    def clean(self) -> None:
        super().clean()
        if self.exam_id and self.exam.institution_id != self.institution_id:
            raise ValidationError({"exam": _("Exam belongs to a different institution.")})
        if self.enrollment_id and self.enrollment.institution_id != self.institution_id:
            raise ValidationError(
                {"enrollment": _("Enrollment belongs to a different institution.")}
            )


class ExamApproval(TenantScopedModel):
    """Append-only exam approval decision history (D06 7.4)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    exam = models.ForeignKey(Exam, on_delete=models.PROTECT, related_name="approvals")
    decision = models.CharField(
        max_length=20,
        choices=[("APPROVED", _("Approved")), ("REJECTED", _("Rejected"))],
    )
    decided_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="exam_approval_decisions",
    )
    comment = models.TextField(blank=True, default="")

    class Meta:
        db_table = "exam_approvals"
        ordering = ["created_at"]
