"""Data models for subscription plans and institution entitlements (OCE-50 / M5.14).

Derived from:
- D06 Database Design Section 11 (subscription_plans, entitlements,
  plan_entitlements, institution_plan_assignments)
- D55-D66 (owner-approved OCE-50 decisions)
"""

from __future__ import annotations

import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import InstitutionType

from .constants import AssignmentStatus, PaymentStatus


class Plan(models.Model):
    """Platform-level subscription plan definition (D06 Section 11.1).

    Invariants:
    - ``code`` is immutable after creation and unique across the platform.
    - ``student_limit`` is only meaningful when ``unlimited_students`` is False.
    - ``NULL`` + ``unlimited_students=False`` means "not configured" (D55/D63),
      never unlimited.
    - No billing period is stored (DEC-09: period is unspecified).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.SlugField(max_length=60, unique=True, db_index=True)
    name = models.CharField(max_length=120)
    institution_type = models.CharField(
        max_length=30,
        choices=InstitutionType.choices,
        db_index=True,
    )
    price_amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency_code = models.CharField(max_length=3, default="BDT")
    student_limit = models.PositiveIntegerField(null=True, blank=True)
    unlimited_students = models.BooleanField(default=False)
    storage_limit_bytes = models.PositiveBigIntegerField(
        null=True,
        blank=True,
        help_text=_("Total private file storage allowance in bytes (D79)."),
    )
    unlimited_storage = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "subscription_plans"
        ordering = ["price_amount", "name"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(student_limit__isnull=True) | models.Q(unlimited_students=False),
                name="plan_limit_not_set_when_unlimited",
            ),
            models.CheckConstraint(
                condition=models.Q(price_amount__gte=0),
                name="plan_price_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(storage_limit_bytes__isnull=True)
                | models.Q(unlimited_storage=False),
                name="plan_storage_limit_not_set_when_unlimited",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"

    @property
    def limit_state(self) -> str:
        """Return ``CAPPED``, ``UNLIMITED`` or ``UNSET`` (D63)."""
        if self.unlimited_students:
            return "UNLIMITED"
        if self.student_limit is None:
            return "UNSET"
        return "CAPPED"

    def clean(self) -> None:
        super().clean()
        if self.unlimited_students and self.student_limit is not None:
            raise ValidationError(
                {"student_limit": _("An unlimited plan cannot define a numeric student limit.")}
            )
        if self.price_amount is not None and self.price_amount < 0:
            raise ValidationError({"price_amount": _("Price cannot be negative.")})
        if self.unlimited_storage and self.storage_limit_bytes is not None:
            raise ValidationError(
                {
                    "storage_limit_bytes": _(
                        "An unlimited plan cannot define a numeric storage limit."
                    )
                }
            )


class Entitlement(models.Model):
    """Catalogue of plan capabilities (D06 Section 11.2)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=100, unique=True, db_index=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True, default="")
    value_type = models.CharField(max_length=20, default="BOOLEAN")

    class Meta:
        db_table = "entitlements"
        ordering = ["code"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class PlanEntitlement(models.Model):
    """Per-plan entitlement flag (D06 Section 11.2, D66 constraints)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="entitlement_grants")
    entitlement = models.ForeignKey(
        Entitlement, on_delete=models.PROTECT, related_name="plan_grants"
    )
    enabled = models.BooleanField(default=False)
    config_value = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "plan_entitlements"
        ordering = ["plan_id", "entitlement__code"]
        constraints = [
            models.UniqueConstraint(
                fields=["plan", "entitlement"],
                name="unique_plan_entitlement",
            ),
        ]

    def __str__(self) -> str:
        state = "enabled" if self.enabled else "disabled"
        return f"{self.plan.code}:{self.entitlement.code} ({state})"


class InstitutionPlanAssignment(models.Model):
    """Historical institution-to-plan assignment (D06 Section 11.3, D64).

    Exactly one row per institution may be ``ACTIVE``; a new assignment
    supersedes the previous row in the same transaction and takes effect
    immediately. Rows are never deleted.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        related_name="plan_assignments",
    )
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="assignments")
    assigned_by_owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="plan_assignments_made",
    )
    effective_from = models.DateTimeField(default=timezone.now)
    effective_to = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=AssignmentStatus.choices,
        default=AssignmentStatus.ACTIVE,
        db_index=True,
    )
    assignment_note = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "institution_plan_assignments"
        ordering = ["-effective_from", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution"],
                condition=models.Q(status=AssignmentStatus.ACTIVE),
                name="unique_active_plan_assignment_per_institution",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "status", "effective_from"],
                name="idx_plan_assign_inst_status",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.institution_id} -> {self.plan.code} ({self.status})"


class PaymentTransaction(models.Model):
    """Provider-neutral payment attempt for a plan purchase (DEC-04).

    The row is created before the buyer leaves for the hosted checkout and is
    confirmed only by a signature-verified server callback. Currency and amount
    are captured at creation time so a later price change cannot affect an
    in-flight payment.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        related_name="payment_transactions",
    )
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="payments")
    provider = models.CharField(max_length=40, default="mock")
    provider_reference = models.CharField(max_length=120, unique=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency_code = models.CharField(max_length=3, default="BDT")
    status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
        db_index=True,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payment_transactions",
    )
    callback_payload = models.JSONField(default=dict, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "subscription_payments"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gte=0),
                name="payment_amount_non_negative",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.provider_reference} ({self.status})"
