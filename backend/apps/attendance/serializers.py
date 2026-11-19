"""DRF serializers for attendance (OCE-40 / M5.4)."""

from __future__ import annotations

from rest_framework import serializers

from .constants import AttendanceStatus
from .models import AttendanceEvent, AttendancePeriod, AttendanceRecord


class AttendancePeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendancePeriod
        fields = [
            "id",
            "name",
            "period_number",
            "start_time",
            "end_time",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class AttendanceRecordSerializer(serializers.ModelSerializer):
    enrollment_id = serializers.UUIDField(read_only=True)
    student_id = serializers.IntegerField(source="enrollment.student_id", read_only=True)
    student_name = serializers.CharField(source="enrollment.student.name", read_only=True)
    class_id = serializers.UUIDField(source="enrollment.class_grade_id", read_only=True)
    class_name = serializers.CharField(source="enrollment.class_grade.name", read_only=True)
    period_name = serializers.CharField(source="period.name", read_only=True)

    class Meta:
        model = AttendanceRecord
        fields = [
            "id",
            "enrollment_id",
            "student_id",
            "student_name",
            "class_id",
            "class_name",
            "attendance_date",
            "period",
            "period_name",
            "status",
            "recorded_at",
            "updated_at",
            "correction_reason",
        ]
        read_only_fields = fields


class AttendanceEventSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(
        source="actor_membership.user.name", read_only=True, default=""
    )

    class Meta:
        model = AttendanceEvent
        fields = [
            "id",
            "event_type",
            "old_status",
            "new_status",
            "actor_name",
            "reason",
            "created_at",
        ]
        read_only_fields = fields


class AttendanceRecordDetailSerializer(AttendanceRecordSerializer):
    events = AttendanceEventSerializer(many=True, read_only=True)

    class Meta(AttendanceRecordSerializer.Meta):
        fields = [*AttendanceRecordSerializer.Meta.fields, "events"]
        read_only_fields = fields


class BulkAttendanceRecordSerializer(serializers.Serializer):
    enrollment_id = serializers.UUIDField()
    status = serializers.ChoiceField(choices=AttendanceStatus.choices)


class BulkAttendanceSerializer(serializers.Serializer):
    attendance_date = serializers.DateField()
    class_id = serializers.UUIDField()
    period_id = serializers.UUIDField()
    records = BulkAttendanceRecordSerializer(many=True)
    correction_reason = serializers.CharField(required=False, allow_blank=True, default="")


class AttendanceCorrectionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=AttendanceStatus.choices)
    correction_reason = serializers.CharField(required=False, allow_blank=True, default="")


class AttendancePeriodCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=50)
    start_time = serializers.TimeField()
    end_time = serializers.TimeField()
    period_number = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False, default=True)


class AttendancePeriodUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=50, required=False)
    start_time = serializers.TimeField(required=False)
    end_time = serializers.TimeField(required=False)
    period_number = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)
