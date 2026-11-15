"""Serializers for dead-letter task monitoring and administration (M4.1, OCE-71)."""

from rest_framework import serializers

from .models import DeadLetterStatus, DeadLetterTask


class DeadLetterTaskSerializer(serializers.ModelSerializer):
    """Read-only serializer for inspecting dead-letter tasks."""

    class Meta:
        model = DeadLetterTask
        fields = [
            "id",
            "task_id",
            "task_name",
            "queue",
            "institution",
            "correlation_id",
            "args",
            "kwargs",
            "exception_class",
            "error_message",
            "traceback",
            "retry_count",
            "status",
            "created_at",
            "updated_at",
            "resolved_at",
            "resolved_by",
        ]
        read_only_fields = fields


class DeadLetterTaskFilterSerializer(serializers.Serializer):
    """Filter parameters for dead-letter task listing."""

    status = serializers.ChoiceField(choices=DeadLetterStatus.choices, required=False)
    task_name = serializers.CharField(required=False, max_length=255)
    queue = serializers.CharField(required=False, max_length=64)
    limit = serializers.IntegerField(required=False, min_value=1, max_value=100, default=20)
    offset = serializers.IntegerField(required=False, min_value=0, default=0)
