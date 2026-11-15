"""Serializers for SMS notification management and delivery inspection (M4.3, OCE-73)."""

from __future__ import annotations

from rest_framework import serializers

from apps.users.validators import normalize_phone_number

from .models import SMSMessage, SMSPurpose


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
