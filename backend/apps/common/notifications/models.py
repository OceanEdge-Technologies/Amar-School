"""Data models for SMS, Push, Email, and In-App notification dispatch and delivery tracking (M4.3, M4.4, OCE-73, OCE-74).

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
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.context import get_current_tenant_id

# ==============================================================================
# SMS Enums & Models (M4.3, OCE-73)
# ==============================================================================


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
    """Default model manager enforcing tenant isolation for SMS messages."""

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


# ==============================================================================
# Push, Email, In-App Notification Enums & Models (M4.4, OCE-74)
# ==============================================================================


class NotificationChannel(models.TextChoices):
    """Supported communication channels for alert dispatch."""

    SMS = "SMS", _("SMS")
    EMAIL = "EMAIL", _("Email")
    PUSH = "PUSH", _("Push Notification")
    IN_APP = "IN_APP", _("In-App Alert")


class NotificationCategory(models.TextChoices):
    """Categorization for notifications, alerts, and inbox grouping."""

    ANNOUNCEMENT = "ANNOUNCEMENT", _("General Announcement")
    ATTENDANCE = "ATTENDANCE", _("Attendance Alert")
    EXAM_RESULT = "EXAM_RESULT", _("Exam Result Notice")
    ACADEMIC = "ACADEMIC", _("Academic Update")
    SYSTEM = "SYSTEM", _("System Notice")
    EMERGENCY = "EMERGENCY", _("Emergency Alert")


class NotificationPriority(models.TextChoices):
    """Priority levels controlling dispatch order and UI badging."""

    LOW = "LOW", _("Low")
    NORMAL = "NORMAL", _("Normal")
    HIGH = "HIGH", _("High")
    URGENT = "URGENT", _("Urgent")


class DeliveryStatus(models.TextChoices):
    """Delivery status for email, push, and multi-channel notifications."""

    PENDING = "PENDING", _("Pending Dispatch")
    QUEUED = "QUEUED", _("Queued")
    DELIVERED = "DELIVERED", _("Delivered")
    FAILED = "FAILED", _("Delivery Failed")
    SKIPPED = "SKIPPED", _("Skipped")


class DevicePlatform(models.TextChoices):
    """Client device operating systems for push token registration."""

    ANDROID = "ANDROID", _("Android")
    IOS = "IOS", _("iOS")
    WEB = "WEB", _("Web / PWA")


class DeviceToken(models.Model):
    """Registered push notification device tokens for authenticated users."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="device_tokens",
        db_index=True,
    )
    token = models.CharField(
        max_length=255,
        db_index=True,
        help_text=_("Push notification device token (e.g. FCM / APNS)."),
    )
    platform = models.CharField(
        max_length=20,
        choices=DevicePlatform.choices,
        default=DevicePlatform.ANDROID,
    )
    device_name = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text=_("Optional client device label (e.g. 'Pixel 8', 'Chrome MacOS')."),
    )
    is_active = models.BooleanField(
        default=True,
        db_index=True,
        help_text=_("Whether this token is active and eligible to receive push notifications."),
    )
    last_used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "notification_device_tokens"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "token"],
                name="unique_user_device_token",
            )
        ]
        indexes = [
            models.Index(fields=["user", "is_active"], name="idx_devtoken_user_active"),
        ]

    def __str__(self) -> str:
        return f"DeviceToken({self.user_id}, {self.platform}, active={self.is_active})"


class InAppNotificationQuerySet(models.QuerySet):
    """QuerySet providing helper filters for in-app alert inbox."""

    def unread(self):
        return self.filter(is_read=False)

    def read(self):
        return self.filter(is_read=True)

    def for_user(self, user: settings.AUTH_USER_MODEL):
        return self.filter(recipient=user)

    def for_tenant(self, institution_id: int | str):
        return self.filter(institution_id=institution_id)


class InAppNotification(models.Model):
    """Personalized in-app inbox notification for students, teachers, and staff."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="in_app_notifications",
        db_index=True,
        help_text=_("Recipient user whose in-app inbox receives this alert."),
    )
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column="institution_id",
        related_name="in_app_notifications",
        verbose_name=_("Institution"),
        help_text=_("Associated institution tenant (NULL for platform-wide alerts)."),
    )
    title = models.CharField(max_length=255)
    body = models.TextField()
    category = models.CharField(
        max_length=50,
        choices=NotificationCategory.choices,
        default=NotificationCategory.ANNOUNCEMENT,
        db_index=True,
    )
    priority = models.CharField(
        max_length=20,
        choices=NotificationPriority.choices,
        default=NotificationPriority.NORMAL,
    )
    data = models.JSONField(
        default=dict,
        blank=True,
        help_text=_("Structured client payload: action URLs, entity IDs, deep link metadata."),
    )
    is_read = models.BooleanField(
        default=False,
        db_index=True,
        help_text=_("Whether the recipient has marked this notification as read."),
    )
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = InAppNotificationQuerySet.as_manager()

    class Meta:
        db_table = "in_app_notifications"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["recipient", "is_read", "created_at"],
                name="idx_inapp_recip_read_created",
            ),
            models.Index(
                fields=["institution", "created_at"],
                name="idx_inapp_inst_created",
            ),
        ]

    def mark_as_read(self) -> None:
        """Mark notification as read with current timestamp."""
        if not self.is_read:
            self.is_read = True
            self.read_at = timezone.now()
            self.save(update_fields=["is_read", "read_at", "updated_at"])

    def __str__(self) -> str:
        read_flag = "READ" if self.is_read else "UNREAD"
        return f"InApp({self.recipient_id}: '{self.title}' [{read_flag}])"


class NotificationDeliveryQuerySet(models.QuerySet):
    """QuerySet for tracking channel delivery lifecycle."""

    def for_tenant(self, institution_id: int | str):
        return self.filter(institution_id=institution_id)

    def unscoped(self):
        return self.all()

    def delivered(self):
        return self.filter(status=DeliveryStatus.DELIVERED)

    def failed(self):
        return self.filter(status=DeliveryStatus.FAILED)

    def pending_or_queued(self):
        return self.filter(status__in=[DeliveryStatus.PENDING, DeliveryStatus.QUEUED])


class NotificationDeliveryManager(models.Manager.from_queryset(NotificationDeliveryQuerySet)):
    """Default model manager enforcing tenant isolation for delivery logs."""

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


class NotificationDelivery(models.Model):
    """Audit log and delivery lifecycle tracker for Push, Email, and In-App messages.

    Tracks dispatch queueing, external provider responses, retries, and errors.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column="institution_id",
        related_name="notification_deliveries",
        verbose_name=_("Institution"),
        help_text=_("Tenant context. NULL only for platform-wide alerts."),
    )
    channel = models.CharField(
        max_length=20,
        choices=NotificationChannel.choices,
        db_index=True,
    )
    recipient_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notification_deliveries",
        help_text=_("Associated user recipient."),
    )
    recipient_target = models.CharField(
        max_length=255,
        db_index=True,
        help_text=_("Email address, device token, or identifier for this delivery."),
    )
    title = models.CharField(max_length=255)
    body = models.TextField()
    status = models.CharField(
        max_length=30,
        choices=DeliveryStatus.choices,
        default=DeliveryStatus.PENDING,
        db_index=True,
    )
    provider = models.CharField(
        max_length=50,
        default="mock",
        help_text=_("Provider adapter name (e.g. 'mock', 'fcm', 'smtp', 'sendgrid')."),
    )
    provider_message_id = models.CharField(
        max_length=150,
        blank=True,
        default="",
        help_text=_("External gateway delivery or message tracking ID."),
    )
    error_code = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text=_("Standardized error code upon failure."),
    )
    error_message = models.TextField(
        blank=True,
        default="",
        help_text=_("Detailed error message or exception trace."),
    )
    retry_count = models.PositiveIntegerField(
        default=0,
        help_text=_("Number of background retries attempted."),
    )
    idempotency_key = models.CharField(
        max_length=150,
        blank=True,
        null=True,
        db_index=True,
        help_text=_("Client or system idempotency deduplication key."),
    )
    in_app_notification = models.ForeignKey(
        InAppNotification,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="deliveries",
        help_text=_("Linked in-app notification when channel is IN_APP."),
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text=_("Sanitized operational metadata (action URL, data payload)."),
    )
    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = NotificationDeliveryManager()
    all_objects = models.Manager.from_queryset(NotificationDeliveryQuerySet)()

    class Meta:
        db_table = "notification_deliveries"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["institution", "channel", "status", "created_at"],
                name="idx_notifdel_inst_chan_stat",
            ),
            models.Index(
                fields=["recipient_user", "channel", "created_at"],
                name="idx_notifdel_user_chan",
            ),
            models.Index(
                fields=["institution", "idempotency_key"],
                name="idx_notifdel_inst_idemp",
            ),
        ]

    def __str__(self) -> str:
        return f"Delivery {self.id} [{self.channel}] -> {self.recipient_target} ({self.status})"
