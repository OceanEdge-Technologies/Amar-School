"""Serializers for SMS, Push, Email, and In-App notification management (M4.3, M4.4)."""

from __future__ import annotations

from rest_framework import serializers

from apps.users.validators import normalize_phone_number

from .models import (
    DevicePlatform,
    DeviceToken,
    InAppNotification,
    NotificationCategory,
    NotificationChannel,
    NotificationDelivery,
    NotificationPriority,
    SMSMessage,
    SMSPurpose,
)

# ==============================================================================
# SMS Serializers (M4.3)
# ==============================================================================


class SMSMessageSerializer(serializers.ModelSerializer):
    """Public read-only serializer for SMS logs.

    Security Invariant: Any raw OTP or credentials in historical records remain masked.
    """

    class Meta:
        model = SMSMessage
        fields = [
            "id",
            "recipient_phone",
            "message_text",
            "sender_id",
            "purpose",
            "provider",
            "provider_message_id",
            "status",
            "parts_count",
            "encoding",
            "error_code",
            "error_message",
            "retry_count",
            "idempotency_key",
            "sent_at",
            "delivered_at",
            "created_at",
        ]
        read_only_fields = fields


class SendSMSInputSerializer(serializers.Serializer):
    """Input serializer for sending a single SMS message."""

    recipient_phone = serializers.CharField(max_length=25, required=True)
    message_text = serializers.CharField(max_length=1000, required=True)
    purpose = serializers.ChoiceField(
        choices=SMSPurpose.choices,
        default=SMSPurpose.GENERAL_ANNOUNCEMENT,
        required=False,
    )
    sender_id = serializers.CharField(max_length=50, required=False, allow_blank=True)
    idempotency_key = serializers.CharField(max_length=150, required=False, allow_blank=True)

    def validate_recipient_phone(self, value: str) -> str:
        return normalize_phone_number(value)


class BulkSendSMSInputSerializer(serializers.Serializer):
    """Input serializer for sending bulk SMS messages."""

    recipient_phones = serializers.ListField(
        child=serializers.CharField(max_length=25),
        allow_empty=False,
        max_length=500,
        required=True,
    )
    message_text = serializers.CharField(max_length=1000, required=True)
    purpose = serializers.ChoiceField(
        choices=SMSPurpose.choices,
        default=SMSPurpose.GENERAL_ANNOUNCEMENT,
        required=False,
    )
    sender_id = serializers.CharField(max_length=50, required=False, allow_blank=True)
    idempotency_key_prefix = serializers.CharField(max_length=100, required=False, allow_blank=True)


# ==============================================================================
# Push, Email & In-App Serializers (M4.4)
# ==============================================================================


class DeviceTokenSerializer(serializers.ModelSerializer):
    """Read-only serializer for registered push device tokens."""

    class Meta:
        model = DeviceToken
        fields = [
            "id",
            "token",
            "platform",
            "device_name",
            "is_active",
            "last_used_at",
            "created_at",
        ]
        read_only_fields = fields


class DeviceTokenRegisterSerializer(serializers.Serializer):
    """Input serializer for registering or reactivating client device tokens."""

    token = serializers.CharField(max_length=255, required=True)
    platform = serializers.ChoiceField(
        choices=DevicePlatform.choices,
        default=DevicePlatform.ANDROID,
        required=False,
    )
    device_name = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )


class DeviceTokenDeactivateSerializer(serializers.Serializer):
    """Input serializer for deactivating client device tokens."""

    token = serializers.CharField(max_length=255, required=True)


class InAppNotificationSerializer(serializers.ModelSerializer):
    """Serializer for user in-app inbox notifications."""

    class Meta:
        model = InAppNotification
        fields = [
            "id",
            "recipient_id",
            "institution_id",
            "title",
            "body",
            "category",
            "priority",
            "data",
            "is_read",
            "read_at",
            "created_at",
        ]
        read_only_fields = fields


class NotificationDeliverySerializer(serializers.ModelSerializer):
    """Serializer for tracking delivery status across Push, Email, and In-App channels."""

    class Meta:
        model = NotificationDelivery
        fields = [
            "id",
            "institution_id",
            "channel",
            "recipient_user_id",
            "recipient_target",
            "title",
            "body",
            "status",
            "provider",
            "provider_message_id",
            "error_code",
            "error_message",
            "retry_count",
            "idempotency_key",
            "metadata",
            "sent_at",
            "delivered_at",
            "created_at",
        ]
        read_only_fields = fields


class DispatchNotificationInputSerializer(serializers.Serializer):
    """Input serializer for dispatching multi-channel notifications to user recipients."""

    recipients = serializers.ListField(
        child=serializers.IntegerField(),
        allow_empty=False,
        max_length=500,
        required=True,
        help_text="List of recipient User IDs.",
    )
    channels = serializers.ListField(
        child=serializers.ChoiceField(choices=NotificationChannel.choices),
        allow_empty=False,
        required=True,
        help_text="List of target communication channels (EMAIL, PUSH, IN_APP).",
    )
    title = serializers.CharField(max_length=255, required=True)
    body = serializers.CharField(max_length=5000, required=True)
    category = serializers.ChoiceField(
        choices=NotificationCategory.choices,
        default=NotificationCategory.ANNOUNCEMENT,
        required=False,
    )
    priority = serializers.ChoiceField(
        choices=NotificationPriority.choices,
        default=NotificationPriority.NORMAL,
        required=False,
    )
    data = serializers.DictField(required=False, default=dict)
    recipient_emails = serializers.DictField(
        child=serializers.EmailField(), required=False, default=dict
    )
    idempotency_key = serializers.CharField(max_length=150, required=False, allow_blank=True)
