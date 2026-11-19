"""DRF serializers for leave workflows (OCE-46 / M5.10)."""

from __future__ import annotations

from rest_framework import serializers

from .models import LeaveApplication, LeaveDecision, LeaveRecipient


class LeaveDecisionSerializer(serializers.ModelSerializer):
    decided_by_name = serializers.CharField(
        source="decided_by_membership.user.name", read_only=True
    )

    class Meta:
        model = LeaveDecision
        fields = [
            "id",
            "decision",
            "decided_by_name",
            "comment",
            "is_override",
            "supersedes_decision",
            "created_at",
        ]
        read_only_fields = fields


class LeaveRecipientSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(source="teacher_membership.user.name", read_only=True)

    class Meta:
        model = LeaveRecipient
        fields = ["id", "teacher_membership", "teacher_name"]
        read_only_fields = fields


class LeaveApplicationSerializer(serializers.ModelSerializer):
    applicant_name = serializers.CharField(source="applicant_membership.user.name", read_only=True)
    applicant_role = serializers.CharField(source="applicant_membership.role", read_only=True)
    student_name = serializers.CharField(
        source="student_profile.display_name", read_only=True, default=""
    )
    student_code = serializers.CharField(
        source="student_profile.student_id", read_only=True, default=""
    )
    days_count = serializers.SerializerMethodField()

    class Meta:
        model = LeaveApplication
        fields = [
            "id",
            "applicant_type",
            "applicant_name",
            "applicant_role",
            "student_profile",
            "student_name",
            "student_code",
            "start_date",
            "end_date",
            "days_count",
            "reason",
            "status",
            "submitted_at",
            "decided_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_days_count(self, obj: LeaveApplication) -> int:
        return (obj.end_date - obj.start_date).days + 1


class LeaveApplicationDetailSerializer(LeaveApplicationSerializer):
    recipients = serializers.SerializerMethodField()
    decisions = serializers.SerializerMethodField()

    class Meta(LeaveApplicationSerializer.Meta):
        fields = [*LeaveApplicationSerializer.Meta.fields, "recipients", "decisions"]
        read_only_fields = fields

    def get_recipients(self, obj):
        from .models import LeaveRecipient

        rows = LeaveRecipient.all_objects.filter(leave_application=obj).select_related(
            "teacher_membership__user"
        )
        return LeaveRecipientSerializer(rows, many=True).data

    def get_decisions(self, obj):
        from .models import LeaveDecision

        rows = LeaveDecision.all_objects.filter(leave_application=obj).select_related(
            "decided_by_membership__user"
        )
        return LeaveDecisionSerializer(rows, many=True).data


class LeaveCreateSerializer(serializers.Serializer):
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    reason = serializers.CharField()


class LeaveDecisionCreateSerializer(serializers.Serializer):
    comment = serializers.CharField(required=False, allow_blank=True, default="")
