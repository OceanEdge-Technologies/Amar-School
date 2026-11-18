"""DRF Serializers for Academic Structure entities (OCE-37)."""

from __future__ import annotations

from rest_framework import serializers

from .models import AcademicClass, AcademicYear, Enrollment, Holiday, Subject


class AcademicYearSerializer(serializers.ModelSerializer):
    """Serializer for AcademicYear entity."""

    class Meta:
        model = AcademicYear
        fields = [
            "id",
            "institution_id",
            "name",
            "code",
            "start_date",
            "end_date",
            "status",
            "is_active",
            "description",
            "settings",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "institution_id", "created_at", "updated_at"]

    def validate(self, attrs):
        start_date = attrs.get("start_date") or getattr(self.instance, "start_date", None)
        end_date = attrs.get("end_date") or getattr(self.instance, "end_date", None)
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "End date must be on or after start date."}
            )
        return attrs


class AcademicClassSerializer(serializers.ModelSerializer):
    """Serializer for AcademicClass entity representing School Classes or Coaching Batches."""

    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)

    class Meta:
        model = AcademicClass
        fields = [
            "id",
            "institution_id",
            "name",
            "code",
            "class_type",
            "academic_year",
            "academic_year_name",
            "sort_order",
            "is_active",
            "capacity",
            "description",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "institution_id", "created_at", "updated_at"]


class HolidaySerializer(serializers.ModelSerializer):
    """Serializer for institution-specific Holiday entity."""

    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)

    class Meta:
        model = Holiday
        fields = [
            "id",
            "institution_id",
            "name",
            "academic_year",
            "academic_year_name",
            "start_date",
            "end_date",
            "holiday_type",
            "description",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "institution_id", "created_at", "updated_at"]

    def validate(self, attrs):
        start_date = attrs.get("start_date") or getattr(self.instance, "start_date", None)
        end_date = attrs.get("end_date") or getattr(self.instance, "end_date", None)
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "End date must be on or after start date."}
            )
        return attrs


class EnrollmentSerializer(serializers.ModelSerializer):
    """Serializer for student Enrollment record with immutable academic history references."""

    student_name = serializers.SerializerMethodField()
    student_phone = serializers.CharField(source="student.phone_number", read_only=True)
    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)
    class_name = serializers.CharField(source="class_grade.name", read_only=True)
    previous_class_name = serializers.CharField(
        source="previous_enrollment.class_grade.name", read_only=True
    )

    class Meta:
        model = Enrollment
        fields = [
            "id",
            "institution_id",
            "student",
            "student_name",
            "student_phone",
            "academic_year",
            "academic_year_name",
            "class_grade",
            "class_name",
            "roll_number",
            "status",
            "start_date",
            "end_date",
            "previous_enrollment",
            "previous_class_name",
            "remarks",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "institution_id",
            "student_name",
            "student_phone",
            "academic_year_name",
            "class_name",
            "previous_enrollment",
            "previous_class_name",
            "created_at",
            "updated_at",
        ]

    def get_student_name(self, obj) -> str:
        return obj.student.name or obj.student.phone_number


class PromotionSerializer(serializers.Serializer):
    """Serializer for promoting an individual student to a new class and academic year."""

    target_academic_year_id = serializers.UUIDField(required=True)
    target_class_id = serializers.UUIDField(required=True)
    new_roll_number = serializers.CharField(max_length=50, required=False, allow_blank=True)
    effective_date = serializers.DateField(required=False)
    remarks = serializers.CharField(max_length=500, required=False, allow_blank=True)


class BulkPromotionSerializer(serializers.Serializer):
    """Serializer for bulk promoting an entire cohort/class to the next academic year."""

    source_class_id = serializers.UUIDField(required=True)
    source_academic_year_id = serializers.UUIDField(required=True)
    target_class_id = serializers.UUIDField(required=True)
    target_academic_year_id = serializers.UUIDField(required=True)
    student_ids = serializers.ListField(child=serializers.IntegerField(), required=False)
    effective_date = serializers.DateField(required=False)


class SubjectSerializer(serializers.ModelSerializer):
    """Read serializer for the institution-scoped Subject catalogue (OCE-39)."""

    class Meta:
        model = Subject
        fields = [
            "id",
            "institution_id",
            "name",
            "code",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class SubjectWriteSerializer(serializers.Serializer):
    """Input serializer for creating or updating a Subject."""

    name = serializers.CharField(max_length=120, required=True)
    code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    is_active = serializers.BooleanField(required=False, default=True)

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Subject name is required.")
        return cleaned

    def validate_code(self, value: str) -> str:
        return value.strip()
