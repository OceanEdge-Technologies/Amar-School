"""Serializers for User accounts and Institution Memberships."""

from rest_framework import serializers

from .models import InstitutionMembership, MembershipStatus, User, UserRole, UserStatus
from .validators import normalize_phone_number, validate_pin_strength


class UserSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "phone_number",
            "name",
            "status",
            "status_display",
            "is_staff",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_staff", "created_at", "updated_at"]


class UserRegistrationSerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=20)
    pin = serializers.CharField(write_only=True)
    name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    status = serializers.ChoiceField(choices=UserStatus.choices, default=UserStatus.ACTIVE)

    def validate_phone_number(self, value):
        return normalize_phone_number(value)

    def validate_pin(self, value):
        validate_pin_strength(value)
        return value


class ChangePinSerializer(serializers.Serializer):
    old_pin = serializers.CharField(write_only=True)
    new_pin = serializers.CharField(write_only=True)

    def validate_new_pin(self, value):
        validate_pin_strength(value)
        return value


class ResetPinSerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=20)
    new_pin = serializers.CharField(write_only=True)

    def validate_phone_number(self, value):
        return normalize_phone_number(value)

    def validate_new_pin(self, value):
        validate_pin_strength(value)
        return value


class InstitutionMembershipSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source="institution.name", read_only=True)
    user_phone = serializers.CharField(source="user.phone_number", read_only=True)
    user_name = serializers.CharField(source="user.name", read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = InstitutionMembership
        fields = [
            "id",
            "institution",
            "institution_name",
            "user",
            "user_phone",
            "user_name",
            "role",
            "role_display",
            "status",
            "status_display",
            "is_primary",
            "joined_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "institution", "joined_at", "created_at", "updated_at"]


class CreateInstitutionMembershipSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()
    role = serializers.ChoiceField(choices=UserRole.choices)
    status = serializers.ChoiceField(
        choices=MembershipStatus.choices, default=MembershipStatus.ACTIVE
    )
    is_primary = serializers.BooleanField(default=False)

    def validate_user_id(self, value):
        if not User.objects.filter(id=value).exists():
            raise serializers.ValidationError("User does not exist.")
        return value
