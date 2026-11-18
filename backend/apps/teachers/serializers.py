"""DRF serializers for Teacher Profiles and Teacher-Subject Assignments (OCE-39)."""

from __future__ import annotations

from rest_framework import serializers

from apps.academic.serializers import SubjectSerializer
from apps.users.models import InstitutionMembership, UserRole

from .models import TeacherProfile


def _profile_for_membership(membership: InstitutionMembership) -> TeacherProfile | None:
    """Return the prefetched teacher profile for a membership, if one exists."""
    profiles = list(membership.teacher_profiles.all())
    return profiles[0] if profiles else None


def _active_subjects(assignments) -> list[dict]:
    """Serialise active assignment subjects, tolerating prefetched or lazy querysets."""
    subjects = [a.subject for a in assignments if a.is_active]
    subjects.sort(key=lambda s: s.name.lower())
    return SubjectSerializer(subjects, many=True).data


class TeacherDirectorySerializer(serializers.ModelSerializer):
    """Union row for the staff directory: membership data plus optional teacher profile."""

    membership_id = serializers.IntegerField(source="id", read_only=True)
    profile_id = serializers.SerializerMethodField()
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    name_bn = serializers.SerializerMethodField()
    name_en = serializers.SerializerMethodField()
    phone_number = serializers.CharField(source="user.phone_number", read_only=True)
    designation = serializers.SerializerMethodField()
    employee_code = serializers.SerializerMethodField()
    subjects = serializers.SerializerMethodField()

    class Meta:
        model = InstitutionMembership
        fields = [
            "membership_id",
            "profile_id",
            "user_id",
            "name_bn",
            "name_en",
            "phone_number",
            "role",
            "designation",
            "employee_code",
            "status",
            "joined_at",
            "subjects",
        ]
        read_only_fields = fields

    def _profile(self, obj: InstitutionMembership) -> TeacherProfile | None:
        return _profile_for_membership(obj)

    def get_profile_id(self, obj) -> str | None:
        profile = self._profile(obj)
        return str(profile.id) if profile else None

    def get_name_bn(self, obj) -> str:
        profile = self._profile(obj)
        return profile.name_bn if profile else ""

    def get_name_en(self, obj) -> str:
        profile = self._profile(obj)
        return profile.name_en if profile else (obj.user.name or "")

    def get_designation(self, obj) -> str:
        profile = self._profile(obj)
        return profile.designation if profile else ""

    def get_employee_code(self, obj) -> str:
        profile = self._profile(obj)
        return profile.employee_code if profile else ""

    def get_subjects(self, obj) -> list[dict]:
        return _active_subjects(obj.subject_assignments.all())


class TeacherProfileSerializer(serializers.ModelSerializer):
    """Detail serializer for a TeacherProfile, reading identity and lifecycle from M3."""

    membership_id = serializers.IntegerField(source="membership.id", read_only=True)
    user_id = serializers.SerializerMethodField()
    phone_number = serializers.SerializerMethodField()
    role = serializers.CharField(source="membership.role", read_only=True)
    status = serializers.CharField(source="membership.status", read_only=True)
    joined_at = serializers.DateTimeField(source="membership.joined_at", read_only=True)
    subjects = serializers.SerializerMethodField()

    class Meta:
        model = TeacherProfile
        fields = [
            "id",
            "institution_id",
            "membership_id",
            "user_id",
            "name_bn",
            "name_en",
            "phone_number",
            "role",
            "designation",
            "employee_code",
            "status",
            "joined_at",
            "subjects",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_user_id(self, obj: TeacherProfile) -> int | None:
        return obj.membership.user_id if obj.membership_id else None

    def get_phone_number(self, obj: TeacherProfile) -> str:
        return obj.membership.user.phone_number if obj.membership_id else ""

    def get_subjects(self, obj: TeacherProfile) -> list[dict]:
        if not obj.membership_id:
            return []
        return _active_subjects(obj.membership.subject_assignments.all())


class TeacherCreateSerializer(serializers.Serializer):
    """Input serializer for creating a teacher profile and its teaching membership."""

    name_bn = serializers.CharField(max_length=255)
    name_en = serializers.CharField(max_length=255)
    phone_number = serializers.CharField(max_length=25)
    role = serializers.ChoiceField(
        choices=[UserRole.TEACHER, UserRole.HEAD_TEACHER],
        default=UserRole.TEACHER,
        required=False,
    )
    employee_code = serializers.CharField(
        max_length=50, required=False, allow_blank=True, default=""
    )
    designation = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )


class TeacherUpdateSerializer(serializers.Serializer):
    """Input serializer for mutable teacher profile fields only."""

    name_bn = serializers.CharField(max_length=255, required=False)
    name_en = serializers.CharField(max_length=255, required=False)
    employee_code = serializers.CharField(max_length=50, required=False, allow_blank=True)
    designation = serializers.CharField(max_length=100, required=False, allow_blank=True)


class SubjectAssignmentSerializer(serializers.Serializer):
    """Input serializer for assigning a subject to a teacher."""

    subject_id = serializers.UUIDField()
