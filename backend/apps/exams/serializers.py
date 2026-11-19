"""DRF serializers for exam setup (OCE-41 / M5.5)."""

from __future__ import annotations

from rest_framework import serializers

from .models import Exam, ExamType


class ExamTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamType
        fields = [
            "id",
            "name",
            "requires_head_teacher_approval",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ExamTypeWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    requires_head_teacher_approval = serializers.BooleanField(required=False, default=False)
    is_active = serializers.BooleanField(required=False, default=True)


class ExamSerializer(serializers.ModelSerializer):
    exam_type_id = serializers.UUIDField(read_only=True)
    exam_type_name = serializers.CharField(source="exam_type.name", read_only=True)
    academic_year_id = serializers.UUIDField(read_only=True)
    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)
    class_id = serializers.UUIDField(source="academic_class_id", read_only=True)
    class_name = serializers.CharField(source="academic_class.name", read_only=True)
    subject_id = serializers.UUIDField(read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    created_by_id = serializers.IntegerField(source="created_by_membership.user_id", read_only=True)
    created_by_name = serializers.CharField(
        source="created_by_membership.user.name", read_only=True
    )

    class Meta:
        model = Exam
        fields = [
            "id",
            "title",
            "exam_type_id",
            "exam_type_name",
            "academic_year_id",
            "academic_year_name",
            "class_id",
            "class_name",
            "subject_id",
            "subject_name",
            "exam_date",
            "maximum_marks",
            "status",
            "created_by_id",
            "created_by_name",
            "published_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class ExamCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    academic_year_id = serializers.UUIDField()
    exam_type_id = serializers.UUIDField()
    class_id = serializers.UUIDField()
    subject_id = serializers.UUIDField()
    exam_date = serializers.DateField(required=False, allow_null=True)
    maximum_marks = serializers.DecimalField(
        max_digits=8, decimal_places=2, required=False, allow_null=True
    )


class ExamUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200, required=False)
    exam_date = serializers.DateField(required=False, allow_null=True)
    maximum_marks = serializers.DecimalField(
        max_digits=8, decimal_places=2, required=False, allow_null=True
    )
    exam_type_id = serializers.UUIDField(required=False)
    subject_id = serializers.UUIDField(required=False)


class ExamMarkInputSerializer(serializers.Serializer):
    enrollment_id = serializers.UUIDField()
    entry_status = serializers.ChoiceField(choices=["ENTERED", "ABSENT", "NOT_ENTERED"])
    marks_obtained = serializers.DecimalField(
        max_digits=8, decimal_places=2, required=False, allow_null=True
    )


class ExamMarksSaveSerializer(serializers.Serializer):
    records = ExamMarkInputSerializer(many=True)


class ExamMarkRowSerializer(serializers.Serializer):
    enrollment_id = serializers.UUIDField()
    student_id = serializers.IntegerField()
    student_name = serializers.CharField()
    roll_number = serializers.CharField(allow_blank=True)
    entry_status = serializers.CharField()
    marks_obtained = serializers.DecimalField(max_digits=8, decimal_places=2, allow_null=True)
    percentage = serializers.DecimalField(max_digits=6, decimal_places=2, allow_null=True)


class ExamDecisionSerializer(serializers.Serializer):
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class ExamResultRowSerializer(serializers.Serializer):
    enrollment_id = serializers.UUIDField()
    student_id = serializers.IntegerField()
    student_name = serializers.CharField()
    marks_obtained = serializers.DecimalField(max_digits=8, decimal_places=2, allow_null=True)
    maximum_marks = serializers.DecimalField(max_digits=8, decimal_places=2, allow_null=True)
    percentage = serializers.DecimalField(max_digits=6, decimal_places=2, allow_null=True)
    entry_status = serializers.CharField()


class ExamResultsSerializer(serializers.Serializer):
    exam_id = serializers.UUIDField()
    title = serializers.CharField()
    status = serializers.CharField()
    published_at = serializers.DateTimeField(allow_null=True)
    maximum_marks = serializers.DecimalField(max_digits=8, decimal_places=2, allow_null=True)
    results = ExamResultRowSerializer(many=True)
