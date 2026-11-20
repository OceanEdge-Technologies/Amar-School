"""Serializers for communication settings (OCE-55)."""

from rest_framework import serializers

from .constants import AbsenceSMSMode
from .models import CommunicationSetting


class CommunicationSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = CommunicationSetting
        fields = ["id", "absence_sms_mode", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_absence_sms_mode(self, value):
        if value not in AbsenceSMSMode.values:
            raise serializers.ValidationError("Unsupported absence SMS mode.")
        return value
