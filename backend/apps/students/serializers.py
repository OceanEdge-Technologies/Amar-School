"""DRF Serializers for Student Profiles and Enrollment Management (OCE-38 / M5.2).

Derived from:
- D07 API Specification Section 5
- D06 Database Design Section 4.5
- D05 Business Rules Section 4
"""

from __future__ import annotations

from rest_framework import serializers

from apps.academic.models import Enrollment
from apps.users.models import GuardianRelationship, StudentGuardian
from apps.users.validators import normalize_phone_number

from .constants import BloodGroup, Gender, StudentStatus
from .models import StudentProfile


class StudentEnrollmentBriefSerializer(serializers.ModelSerializer):
    """Brief serializer representing an enrollment record linked to a student."""

    class_name = serializers.CharField(source="class_grade.name", read_only=True)
    academic_year_name = serializers.CharField(source="academic_year.name", read_only=True)

    class Meta:
        model = Enrollment
        fields = [
            "id",
            "academic_year",
            "academic_year_name",
            "class_grade",
            "class_name",
            "roll_number",
            "status",
            "start_date",
            "end_date",
        ]


class StudentGuardianBriefSerializer(serializers.ModelSerializer):
    """Brief serializer representing a guardian contact linked to a student."""

    guardian_id = serializers.UUIDField(source="guardian.id", read_only=True)
    name = serializers.CharField(source="guardian.name", read_only=True)
    phone_number = serializers.CharField(source="guardian.phone_number", read_only=True)

    class Meta:
        model = StudentGuardian
        fields = [
            "id",
            "guardian_id",
            "name",
            "phone_number",
            "relationship",
            "relationship_label",
            "is_primary",
            "can_receive_sms",
        ]


def _normalize_contact_phone(value: str) -> str:
    """Normalize an optional student contact phone; blank remains blank."""
    if value is None:
        return ""
    cleaned = str(value).strip()
    if not cleaned:
        return ""
    try:
        return normalize_phone_number(cleaned)
    except Exception as exc:
        raise serializers.ValidationError(
            "Enter a valid Bangladeshi mobile number or leave this field blank."
        ) from exc


class StudentProfileSerializer(serializers.ModelSerializer):
    """Public read/list serializer for StudentProfile."""

    display_name = serializers.CharField(read_only=True)
    phone_number = serializers.CharField(source="user.phone_number", read_only=True)

    # Active enrollment computed fields
    class_id = serializers.SerializerMethodField()
    class_name = serializers.SerializerMethodField()
    academic_year_id = serializers.SerializerMethodField()
    academic_year_name = serializers.SerializerMethodField()
    roll_number = serializers.SerializerMethodField()

    # Primary guardian computed fields
    primary_guardian_name = serializers.SerializerMethodField()
    primary_guardian_phone = serializers.SerializerMethodField()

    class Meta:
        model = StudentProfile
        fields = [
            "id",
            "institution_id",
            "user_id",
            "student_id",
            "admission_number",
            "name_bn",
            "name_en",
            "display_name",
            "phone_number",
            "contact_phone",
            "date_of_birth",
            "gender",
            "blood_group",
            "emergency_contact",
            "address",
            "status",
            "is_archived",
            "archived_at",
            "archived_reason",
            "class_id",
            "class_name",
            "academic_year_id",
            "academic_year_name",
            "roll_number",
            "primary_guardian_name",
            "primary_guardian_phone",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_class_id(self, obj: StudentProfile) -> str | None:
        active_enr = obj.active_enrollment
        return str(active_enr.class_grade_id) if active_enr else None

    def get_class_name(self, obj: StudentProfile) -> str | None:
        active_enr = obj.active_enrollment
        return active_enr.class_grade.name if active_enr else None

    def get_academic_year_id(self, obj: StudentProfile) -> str | None:
        active_enr = obj.active_enrollment
        return str(active_enr.academic_year_id) if active_enr else None

    def get_academic_year_name(self, obj: StudentProfile) -> str | None:
        active_enr = obj.active_enrollment
        return active_enr.academic_year.name if active_enr else None

    def get_roll_number(self, obj: StudentProfile) -> str | None:
        active_enr = obj.active_enrollment
        return active_enr.roll_number if active_enr else None

    def get_primary_guardian_name(self, obj: StudentProfile) -> str | None:
        links = obj.guardian_links_list()
        first_guard = next((link for link in links if link.is_primary), None)
        if first_guard is None and links:
            first_guard = links[0]
        return first_guard.guardian.name if first_guard else None

    def get_primary_guardian_phone(self, obj: StudentProfile) -> str | None:
        links = obj.guardian_links_list()
        first_guard = next((link for link in links if link.is_primary), None)
        if first_guard is None and links:
            first_guard = links[0]
        return first_guard.guardian.phone_number if first_guard else None


class StudentDetailSerializer(StudentProfileSerializer):
    """Detailed serializer for StudentProfile including enrollment history and guardians."""

    enrollment_history = serializers.SerializerMethodField()
    guardians = serializers.SerializerMethodField()

    class Meta(StudentProfileSerializer.Meta):
        fields = StudentProfileSerializer.Meta.fields + [
            "enrollment_history",
            "guardians",
            "metadata",
        ]

    def get_enrollment_history(self, obj: StudentProfile) -> list[dict]:
        enrollments = obj.enrollments.select_related("class_grade", "academic_year")
        return StudentEnrollmentBriefSerializer(enrollments, many=True).data

    def get_guardians(self, obj: StudentProfile) -> list[dict]:
        return StudentGuardianBriefSerializer(obj.guardian_links_list(), many=True).data


class StudentCreateSerializer(serializers.Serializer):
    """Input serializer for enrolling / creating a student."""

    student_id = serializers.CharField(max_length=50, required=True)
    name_bn = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    name_en = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    admission_number = serializers.CharField(
        max_length=50, required=False, allow_blank=True, default=""
    )
    phone_number = serializers.CharField(
        max_length=25, required=False, allow_blank=True, default=""
    )
    contact_phone = serializers.CharField(
        max_length=25, required=False, allow_blank=True, default=""
    )
    date_of_birth = serializers.DateField(required=False, allow_null=True, default=None)
    gender = serializers.ChoiceField(
        choices=Gender.choices, default=Gender.UNSPECIFIED, required=False
    )
    blood_group = serializers.ChoiceField(
        choices=BloodGroup.choices, default=BloodGroup.UNKNOWN, required=False
    )
    emergency_contact = serializers.CharField(
        max_length=30, required=False, allow_blank=True, default=""
    )
    address = serializers.CharField(required=False, allow_blank=True, default="")
    status = serializers.ChoiceField(
        choices=StudentStatus.choices, default=StudentStatus.ACTIVE, required=False
    )

    # Optional initial class placement & academic year
    class_grade = serializers.CharField(required=False, allow_blank=True, default="")
    class_grade_id = serializers.CharField(required=False, allow_blank=True, default="")
    academic_year = serializers.CharField(required=False, allow_blank=True, default="")
    academic_year_id = serializers.CharField(required=False, allow_blank=True, default="")
    roll_number = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")

    # Optional guardian details
    guardian_name = serializers.CharField(
        max_length=200, required=False, allow_blank=True, default=""
    )
    guardian_phone = serializers.CharField(
        max_length=25, required=False, allow_blank=True, default=""
    )
    guardian_relationship = serializers.CharField(
        max_length=50, required=False, allow_blank=True, default=GuardianRelationship.LEGAL_GUARDIAN
    )

    def validate_contact_phone(self, value):
        return _normalize_contact_phone(value)

    def validate(self, attrs):
        if not attrs.get("name_bn") and not attrs.get("name_en"):
            raise serializers.ValidationError(
                {"name": "Either name_bn or name_en must be provided."}
            )
        return attrs


class StudentUpdateSerializer(serializers.Serializer):
    """Input serializer for updating student profile demographic fields."""

    student_id = serializers.CharField(max_length=50, required=False)
    name_bn = serializers.CharField(max_length=255, required=False, allow_blank=True)
    name_en = serializers.CharField(max_length=255, required=False, allow_blank=True)
    admission_number = serializers.CharField(max_length=50, required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    gender = serializers.ChoiceField(choices=Gender.choices, required=False)
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices, required=False)
    contact_phone = serializers.CharField(max_length=25, required=False, allow_blank=True)
    emergency_contact = serializers.CharField(max_length=30, required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    status = serializers.ChoiceField(choices=StudentStatus.choices, required=False)

    def validate_contact_phone(self, value):
        return _normalize_contact_phone(value)


class StudentArchiveSerializer(serializers.Serializer):
    """Input serializer for archiving a student profile."""

    reason = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")


class StudentContactPhoneSerializer(serializers.Serializer):
    """Self-service optional contact phone update."""

    contact_phone = serializers.CharField(
        max_length=25, required=False, allow_blank=True, default=""
    )

    def validate_contact_phone(self, value):
        return _normalize_contact_phone(value)
