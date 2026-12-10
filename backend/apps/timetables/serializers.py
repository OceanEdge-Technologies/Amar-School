"""DRF serializers for timetables (OCE-57 / M5.21)."""

from __future__ import annotations

from rest_framework import serializers

from .models import TimetableAssignment


class TimetableAssignmentSerializer(serializers.ModelSerializer):
    class_id = serializers.UUIDField(source="academic_class_id", read_only=True)
    class_name = serializers.CharField(source="academic_class.name", read_only=True)
    subject_id = serializers.UUIDField(read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    teacher_name = serializers.SerializerMethodField()
    teacher_membership_id = serializers.IntegerField(read_only=True)
    period_name = serializers.CharField(source="period.name", read_only=True)
    period_number = serializers.IntegerField(source="period.period_number", read_only=True)
    start_time = serializers.TimeField(source="period.start_time", read_only=True)
    end_time = serializers.TimeField(source="period.end_time", read_only=True)
    academic_year_id = serializers.UUIDField(read_only=True)
    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)

    class Meta:
        model = TimetableAssignment
        fields = [
            "id",
            "academic_year_id",
            "academic_year_name",
            "class_id",
            "class_name",
            "subject_id",
            "subject_name",
            "teacher_membership_id",
            "teacher_name",
            "period",
            "period_name",
            "period_number",
            "start_time",
            "end_time",
            "weekday",
            "effective_from",
            "effective_to",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_teacher_name(self, obj: TimetableAssignment) -> str:
        membership = obj.teacher_membership
        if membership is None:
            return ""
        profiles = list(membership.teacher_profiles.all())
        if profiles:
            profile = profiles[0]
            if profile.name_en or profile.name_bn:
                return profile.name_en or profile.name_bn
        if membership.user_id:
            return membership.user.name or membership.user.phone_number or ""
        return ""


class TimetableCreateSerializer(serializers.Serializer):
    academic_year_id = serializers.UUIDField()
    class_id = serializers.UUIDField()
    subject_id = serializers.UUIDField()
    teacher_membership_id = serializers.IntegerField()
    period_id = serializers.UUIDField()
    weekday = serializers.IntegerField(min_value=0, max_value=6)
    effective_from = serializers.DateField(required=False, allow_null=True)
    effective_to = serializers.DateField(required=False, allow_null=True)


class TimetableUpdateSerializer(serializers.Serializer):
    subject_id = serializers.UUIDField(required=False)
    teacher_membership_id = serializers.IntegerField(required=False)
    period_id = serializers.UUIDField(required=False)
    weekday = serializers.IntegerField(min_value=0, max_value=6, required=False)
    effective_from = serializers.DateField(required=False, allow_null=True)
    effective_to = serializers.DateField(required=False, allow_null=True)
