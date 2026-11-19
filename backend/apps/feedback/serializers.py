"""DRF serializers for feedback and observations (OCE-53 / M5.17)."""

from __future__ import annotations

from rest_framework import serializers

from .models import ClassQualityObservation, TeacherFeedback


class TeacherFeedbackSerializer(serializers.ModelSerializer):
    teacher_membership_id = serializers.IntegerField(read_only=True)
    teacher_name = serializers.CharField(source="teacher_membership.user.name", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)
    student_name = serializers.SerializerMethodField()

    class Meta:
        model = TeacherFeedback
        fields = [
            "id",
            "teacher_membership_id",
            "teacher_name",
            "subject_name",
            "academic_year_name",
            "clarity",
            "helpfulness",
            "pace",
            "conduct",
            "effectiveness",
            "comment",
            "moderation_status",
            "moderation_comment",
            "created_at",
            "student_name",
        ]
        read_only_fields = fields

    def get_student_name(self, obj: TeacherFeedback) -> str:
        membership = self.context.get("membership")
        if membership is None:
            return ""
        if membership.role == "TEACHER":
            return ""
        return obj.student_profile.display_name


class TeacherFeedbackCreateSerializer(serializers.Serializer):
    teacher_membership_id = serializers.IntegerField()
    subject_id = serializers.UUIDField()
    academic_year_id = serializers.UUIDField()
    clarity = serializers.IntegerField(min_value=1, max_value=5)
    helpfulness = serializers.IntegerField(min_value=1, max_value=5)
    pace = serializers.IntegerField(min_value=1, max_value=5)
    conduct = serializers.IntegerField(min_value=1, max_value=5)
    effectiveness = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class FeedbackModerationSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["APPROVED", "REJECTED"])
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class ClassQualityObservationSerializer(serializers.ModelSerializer):
    class_id = serializers.UUIDField(source="academic_class_id", read_only=True)
    class_name = serializers.CharField(source="academic_class.name", read_only=True)
    teacher_membership_id = serializers.IntegerField(read_only=True)
    teacher_name = serializers.CharField(source="teacher_membership.user.name", read_only=True)
    reviewer_name = serializers.CharField(source="reviewer_membership.user.name", read_only=True)
    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)

    class Meta:
        model = ClassQualityObservation
        fields = [
            "id",
            "academic_year_name",
            "class_id",
            "class_name",
            "teacher_membership_id",
            "teacher_name",
            "reviewer_name",
            "observation_date",
            "regularity_notes",
            "punctuality_notes",
            "syllabus_progress_notes",
            "observations",
            "improvement_plan",
            "teacher_response",
            "responded_at",
            "created_at",
        ]
        read_only_fields = fields


class ClassQualityObservationCreateSerializer(serializers.Serializer):
    academic_year_id = serializers.UUIDField()
    class_id = serializers.UUIDField()
    teacher_membership_id = serializers.IntegerField()
    observation_date = serializers.DateField()
    observations = serializers.CharField()
    regularity_notes = serializers.CharField(required=False, allow_blank=True, default="")
    punctuality_notes = serializers.CharField(required=False, allow_blank=True, default="")
    syllabus_progress_notes = serializers.CharField(required=False, allow_blank=True, default="")
    improvement_plan = serializers.CharField(required=False, allow_blank=True, default="")


class ObservationResponseSerializer(serializers.Serializer):
    response = serializers.CharField()
