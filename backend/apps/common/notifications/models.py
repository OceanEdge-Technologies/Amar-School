"""Data models for SMS message dispatch and delivery tracking (M4.3, OCE-73).

Derived from:
- D06 Database Design
- D08 Authentication & Security Section 7, 9
- D14 Multi-Tenant Key Namespacing & Tenant Isolation
- D17 Zero-Cost Local Mocks
- PRD FR-003, FR-023, NFR-003, NFR-007, AUTHZ-002, AUTHZ-008
"""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.context import get_current_tenant_id


class SMSDeliveryStatus(models.TextChoices):
    """Normalized SMS delivery status across all gateway aggregators."""

    PENDING = "PENDING", _("Pending Dispatch")
    QUEUED = "QUEUED", _("Queued by Provider")
    DELIVERED = "DELIVERED", _("Delivered")
    FAILED = "FAILED", _("Delivery Failed")
    REJECTED = "REJECTED", _("Rejected (DND / Invalid)")


class SMSPurpose(models.TextChoices):
    """Business categorization of outbound SMS messages."""

    OTP = "OTP", _("OTP Verification")
    ATTENDANCE_ALERT = "ATTENDANCE_ALERT", _("Attendance Alert")
    RESULT_NOTICE = "RESULT_NOTICE", _("Exam Result Notice")
    GENERAL_ANNOUNCEMENT = "GENERAL_ANNOUNCEMENT", _("General Announcement")
    EMERGENCY = "EMERGENCY", _("Emergency Alert")
    SYSTEM = "SYSTEM", _("System Operational Notice")


class SMSMessageQuerySet(models.QuerySet):
    """QuerySet providing tenant-scoping and status filtering for SMS records."""

    def for_tenant(self, institution_id: int | str):
        """Explicitly scope queryset to a specific institution."""
        return self.filter(institution_id=institution_id)

    def unscoped(self):
        """Unscoped queryset across all institutions and platform messages."""
        return self.all()

    def platform_messages(self):
        """Query global platform messages (e.g. registration OTPs where institution is None)."""
        return self.filter(institution__isnull=True)

    def delivered(self):
        """Filter confirmed delivered messages."""
        return self.filter(status=SMSDeliveryStatus.DELIVERED)

    def failed(self):
        """Filter failed or rejected messages."""
        return self.filter(status__in=[SMSDeliveryStatus.FAILED, SMSDeliveryStatus.REJECTED])

    def pending_or_queued(self):
        """Filter messages in flight."""
        return self.filter(status__in=[SMSDeliveryStatus.PENDING, SMSDeliveryStatus.QUEUED])


class SMSMessageManager(models.Manager.from_queryset(SMSMessageQuerySet)):
    """Default model manager enforcing tenant isolation.

    Automatically filters queries by active `get_current_tenant_id()`.
    Returns `.none()` if no tenant context is active to prevent cross-tenant data leaks,
    unless `.unscoped()` or the model's `all_objects` manager is used.
    """

    def get_queryset(self):
        qs = super().get_queryset()
        tenant_id = get_current_tenant_id()
        if tenant_id is not None:
            return qs.filter(institution_id=tenant_id)
        return qs.none()

    def for_tenant(self, institution_id: int | str):
        return self.model.all_objects.filter(institution_id=institution_id)

    def unscoped(self):
        return self.model.all_objects.all()

    def platform_messages(self):
        return self.model.all_objects.filter(institution__isnull=True)


class SMSMessage(models.Model):
    """Normalized ledger of all outbound SMS dispatches and delivery statuses.

    Security Invariant (AUTH-004, D08 Section 9):
    Raw OTP codes and sensitive credentials are NEVER stored in message_text.
    Verification codes are masked to '******' prior to persistence.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column="institution_id",
        related_name="sms_messages",
        verbose_name=_("Institution"),
        help_text=_("Owning tenant. NULL only for platform-wide authentication OTPs."),
    )
    recipient_phone = models.CharField(
        max_length=20,
        db_index=True,
        help_text=_("E.164 normalized recipient mobile number (+8801XXXXXXXXX)."),
    )
    message_text = models.TextField(
        help_text=_("Sanitized SMS message body. Raw OTP codes are masked before persistence."),
    )
    sender_id = models.CharField(
        max_length=50,
        default="AMAR_SCHOOL",
        help_text=_("Approved telco sender ID / alphanumeric mask."),
    )
    purpose = models.CharField(
        max_length=50,
        choices=SMSPurpose.choices,
        default=SMSPurpose.GENERAL_ANNOUNCEMENT,
        db_index=True,
    )
    provider = models.CharField(
        max_length=50,
        default="mock",
        help_text=_("Gateway adapter name (e.g. 'mock', 'sslwireless', 'bulksms')."),
    )
    provider_message_id = models.CharField(
        max_length=150,
        blank=True,
        default="",
        db_index=True,
        help_text=_("External gateway tracking identifier."),
    )
    status = models.CharField(
        max_length=30,
        choices=SMSDeliveryStatus.choices,
        default=SMSDeliveryStatus.PENDING,
        db_index=True,
    )
    parts_count = models.PositiveIntegerField(
        default=1,
        help_text=_("Number of billable SMS parts based on character count and encoding."),
    )
    encoding = models.CharField(
        max_length=20,
        default="GSM-7",
        help_text=_("Text encoding standard: 'GSM-7' or 'UCS-2'."),
    )
    error_code = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text=_("Standardized gateway or internal error code."),
    )
    error_message = models.TextField(
        blank=True,
        default="",
        help_text=_("Descriptive error details from gateway."),
    )
    retry_count = models.PositiveIntegerField(
        default=0,
        help_text=_("Number of background delivery retry attempts executed."),
    )
    idempotency_key = models.CharField(
        max_length=150,
        blank=True,
        null=True,
        db_index=True,
        help_text=_("Optional client-provided or system-generated deduplication key."),
    )
    sent_by_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="dispatched_sms",
        help_text=_("User actor who initiated or authorized this dispatch."),
    )
    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text=_("Operational context (sanitized)."),
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = SMSMessageManager()
    all_objects = models.Manager.from_queryset(SMSMessageQuerySet)()

    class Meta:
        db_table = "sms_messages"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["institution", "status", "created_at"],
                name="idx_sms_inst_status_created",
            ),
            models.Index(
                fields=["institution", "purpose", "created_at"],
                name="idx_sms_inst_purpose_created",
            ),
            models.Index(
                fields=["recipient_phone", "created_at"],
                name="idx_sms_phone_created",
            ),
            models.Index(
                fields=["institution", "idempotency_key"],
                name="idx_sms_inst_idemp",
            ),
        ]

    def __str__(self) -> str:
        inst_label = self.institution.code if self.institution else "Platform"
        return f"SMS {self.id} -> {self.recipient_phone} [{self.purpose}] ({self.status}) [{inst_label}]"
