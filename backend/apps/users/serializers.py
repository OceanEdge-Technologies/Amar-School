"""Serializers for User accounts and Institution Memberships."""

from rest_framework import serializers

from .models import (
    InstitutionMembership,
    MembershipStatus,
    OTPPurpose,
    User,
    UserRole,
    UserStatus,
)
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


class OTPRequestSerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=20)
    purpose = serializers.ChoiceField(choices=OTPPurpose.choices)
    institution_id = serializers.IntegerField(required=False, allow_null=True)

    def validate_phone_number(self, value):
        return normalize_phone_number(value)


class OTPVerifySerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=20)
    purpose = serializers.ChoiceField(choices=OTPPurpose.choices)
    otp_code = serializers.CharField(max_length=10)
    challenge_id = serializers.UUIDField(required=False, allow_null=True)

    def validate_phone_number(self, value):
        return normalize_phone_number(value)


class RegisterWithOTPSerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=20)
    pin = serializers.CharField(write_only=True)
    name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    verification_token = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    otp_code = serializers.CharField(max_length=10, required=False, allow_blank=True, default="")
    challenge_id = serializers.UUIDField(required=False, allow_null=True)
    institution_id = serializers.IntegerField(required=False, allow_null=True)
    role = serializers.ChoiceField(
        choices=UserRole.choices, required=False, default=UserRole.STUDENT
    )

    def validate_phone_number(self, value):
        return normalize_phone_number(value)

    def validate_pin(self, value):
        validate_pin_strength(value)
        return value

    def validate(self, attrs):
        token = attrs.get("verification_token", "").strip()
        otp = attrs.get("otp_code", "").strip()
        if not token and not otp:
            raise serializers.ValidationError(
                "Either verification_token or otp_code must be provided."
            )
        return attrs


class MembershipApprovalActionSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class LoginSerializer(serializers.Serializer):
    """Serializer for phone + PIN authentication (AUTH-001, SEC-001)."""

    phone_number = serializers.CharField(max_length=20)
    pin = serializers.CharField(write_only=True)

    def validate_phone_number(self, value):
        return normalize_phone_number(value)


class RefreshTokenSerializer(serializers.Serializer):
    """Serializer for rotating and refreshing access tokens (AUTH-006, SEC-004)."""

    refresh_token = serializers.CharField(max_length=1024, required=False, allow_blank=True)


class LogoutSerializer(serializers.Serializer):
    """Serializer for revoking active session tokens upon logout."""

    refresh_token = serializers.CharField(
        max_length=1024, required=False, allow_blank=True, default=""
    )
    all_devices = serializers.BooleanField(required=False, default=False)
