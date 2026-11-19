"""Leave models (OCE-46 / M5.10) derived from D06 Section 6."""

from __future__ import annotations

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel


class LeaveApplicantType(models.TextChoices):
    STUDENT = "STUDENT", _("Student")
    TEACHER = "TEACHER", _("Teacher")


class LeaveStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending")
    APPROVED = "APPROVED", _("Approved")
    REJECTED = "REJECTED", _("Rejected")
    WITHDRAWN = "WITHDRAWN", _("Withdrawn")


class LeaveDecisionType(models.TextChoices):
    APPROVED = "APPROVED", _("Approved")
    REJECTED = "REJECTED", _("Rejected")


class LeaveApplication(TenantScopedModel):
    """Institution-scoped leave request (D06 6.1)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    applicant_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="leave_applications",
    )
    applicant_type = models.CharField(max_length=20, choices=LeaveApplicantType.choices)
    student_profile = models.ForeignKey(
        "students.StudentProfile",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="leave_applications",
    )
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=LeaveStatus.choices,
        default=LeaveStatus.PENDING,
        db_index=True,
    )
    submitted_at = models.DateTimeField(default=timezone.now)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "leave_applications"
        ordering = ["-submitted_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="leave_end_after_start",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "status", "submitted_at"],
                name="idx_leave_inst_status_sub",
            ),
            models.Index(
                fields=["institution", "student_profile", "start_date"],
                name="idx_leave_inst_student_start",
            ),
            models.Index(
                fields=["institution", "applicant_membership", "start_date"],
                name="idx_leave_inst_applicant_start",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.applicant_type} leave {self.start_date}..{self.end_date}"

    def clean(self) -> None:
        super().clean()
        if self.end_date and self.start_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": _("End date cannot be before start date.")})
        if (
            self.applicant_membership_id
            and self.applicant_membership.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"applicant_membership": _("Membership belongs to a different institution.")}
            )
        if self.student_profile_id and self.student_profile.institution_id != self.institution_id:
            raise ValidationError(
                {"student_profile": _("Student belongs to a different institution.")}
            )
        if self.applicant_type == LeaveApplicantType.STUDENT and not self.student_profile_id:
            raise ValidationError(
                {"student_profile": _("Student leave requires a student profile.")}
            )


class LeaveRecipient(TenantScopedModel):
    """Designated teacher recipient for a student leave request (D06 6.2)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    leave_application = models.ForeignKey(
        LeaveApplication, on_delete=models.CASCADE, related_name="recipients"
    )
    teacher_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="leave_recipients",
    )

    class Meta:
        db_table = "leave_recipients"
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "leave_application", "teacher_membership"],
                name="unique_leave_recipient",
            ),
        ]


class LeaveDecision(TenantScopedModel):
    """Append-only leave decision history (D06 6.3)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    leave_application = models.ForeignKey(
        LeaveApplication, on_delete=models.PROTECT, related_name="decisions"
    )
    decision = models.CharField(max_length=20, choices=LeaveDecisionType.choices)
    decided_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="leave_decisions",
    )
    comment = models.TextField(blank=True, default="")
    is_override = models.BooleanField(default=False)
    supersedes_decision = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="superseded_by",
    )

    class Meta:
        db_table = "leave_decisions"
        ordering = ["created_at"]
