"""Serializers for audit log presentation (M3.7, OCE-69)."""

from rest_framework import serializers

from .models import AuditEvent


class AuditEventSerializer(serializers.ModelSerializer):
    """Read-only serializer for AuditEvent records."""

    institution_id = serializers.IntegerField(read_only=True)
    actor_user_id = serializers.IntegerField(read_only=True)
    actor_membership_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = AuditEvent
        fields = [
            "id",
            "institution_id",
            "actor_user_id",
            "actor_membership_id",
            "actor_label",
            "action_code",
            "entity_type",
            "entity_id",
            "occurred_at",
            "request_id",
            "source",
            "ip_address",
            "user_agent",
            "before_data",
            "after_data",
            "metadata",
        ]
        read_only_fields = fields
