"""Serializers for User accounts and Institution Memberships."""

from rest_framework import serializers

from apps.institutions.models import InstitutionStatus, InstitutionType
from apps.institutions.serializers import validate_logo_file

from .models import (
    Guardian,
    GuardianRelationship,
    InstitutionMembership,
    MembershipStatus,
    OTPPurpose,
    StudentGuardian,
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
    """OTP-verified PIN reset payload (D08/SEC-008, AUTH-003).

    A reset is only accepted with a single-use verification token or a valid
    PIN_RESET OTP challenge. A bare phone + new PIN is never sufficient.
    """

    phone_number = serializers.CharField(max_length=20)
    new_pin = serializers.CharField(write_only=True)
    verification_token = serializers.CharField(
        max_length=512, required=False, allow_blank=True, default=""
    )
    otp_code = serializers.CharField(max_length=10, required=False, allow_blank=True, default="")
    challenge_id = serializers.UUIDField(required=False, allow_null=True, default=None)

    def validate_phone_number(self, value):
        return normalize_phone_number(value)

    def validate_new_pin(self, value):
        validate_pin_strength(value)
        return value

    def validate(self, attrs):
        if not attrs.get("verification_token") and not attrs.get("otp_code"):
            raise serializers.ValidationError(
                {
                    "verification_token": "An OTP verification token or otp_code is required to reset a PIN."
                }
            )
        return attrs


class InstitutionMembershipSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source="institution.name", read_only=True)
    institution_code = serializers.CharField(source="institution.code", read_only=True)
    institution_type = serializers.CharField(source="institution.institution_type", read_only=True)
    institution_status = serializers.CharField(source="institution.status", read_only=True)
    institution_logo_url = serializers.SerializerMethodField()
    payment_required = serializers.SerializerMethodField()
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
            "institution_code",
            "institution_type",
            "institution_status",
            "institution_logo_url",
            "payment_required",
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

    def get_institution_logo_url(self, obj: InstitutionMembership) -> str | None:
        if obj.institution_id and obj.institution.logo:
            return obj.institution.logo.url
        return None

    def get_payment_required(self, obj: InstitutionMembership) -> bool:
        return bool(obj.institution_id and obj.institution.status == InstitutionStatus.PENDING)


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
    challenge_id = serializers.UUIDField(required=False, allow_null=True)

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
    name_bn = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    name_en = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    verification_token = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    otp_code = serializers.CharField(max_length=10, required=False, allow_blank=True, default="")
    challenge_id = serializers.UUIDField(required=False, allow_null=True)
    institution_id = serializers.IntegerField(required=False, allow_null=True)
    role = serializers.ChoiceField(choices=UserRole.choices, required=False)
    mode = serializers.ChoiceField(
        choices=[("", "Legacy"), ("join", "Join"), ("create", "Create")],
        required=False,
        default="",
    )
    institution_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    institution_type = serializers.ChoiceField(
        choices=InstitutionType.choices, required=False, default=InstitutionType.SCHOOL
    )
    institution_code = serializers.CharField(
        max_length=50, required=False, allow_blank=True, default=""
    )
    class_code = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    logo = serializers.FileField(required=False, allow_null=True, default=None)
    eiin_or_reg_no = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    contact_phone = serializers.CharField(
        max_length=20, required=False, allow_blank=True, default=""
    )
    contact_email = serializers.EmailField(required=False, allow_blank=True, default="")
    address = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    plan_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    plan_code = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")

    def validate_logo(self, value):
        return validate_logo_file(value)

    def validate_phone_number(self, value):
        return normalize_phone_number(value)

    def validate_pin(self, value):
        validate_pin_strength(value)
        return value

    def validate(self, attrs):
        token = attrs.get("verification_token", "").strip()
        otp = attrs.get("otp_code", "").strip()
        mode = attrs.get("mode") or ""
        institution_id = attrs.get("institution_id")
        institution_code = (attrs.get("institution_code") or "").strip().lower()
        class_code = (attrs.get("class_code") or "").strip().lower()
        attrs["institution_code"] = institution_code
        attrs["class_code"] = class_code
        role = attrs.get("role") or UserRole.STUDENT

        # Teachers, authorized staff, and students joining via school/class code do
        # not require SMS/OTP phone verification.
        skip_otp_for_code_join = (
            mode == "join"
            and (bool(institution_code) or bool(class_code))
            and role in (UserRole.TEACHER, UserRole.AUTHORIZED_STAFF, UserRole.STUDENT)
        )

        if not token and not otp and not skip_otp_for_code_join:
            raise serializers.ValidationError(
                "Either verification_token or otp_code must be provided."
            )

        if mode == "create":
            if institution_id:
                raise serializers.ValidationError(
                    {"institution_id": "Do not select an institution when creating a new one."}
                )
            institution_name = attrs.get("institution_name", "").strip()
            if not institution_name:
                # Account-only leadership sign-up. The head teacher/director
                # creates the institution in the onboarding step after login.
                if role not in (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR):
                    raise serializers.ValidationError(
                        {
                            "role": (
                                "Choose Head Teacher or Coaching Director to start "
                                "a new institution."
                            )
                        }
                    )
                attrs["role"] = role
                return attrs

            expected_role = (
                UserRole.COACHING_DIRECTOR
                if attrs.get("institution_type") == InstitutionType.COACHING_CENTER
                else UserRole.HEAD_TEACHER
            )
            if attrs.get("role") and role != expected_role:
                raise serializers.ValidationError(
                    {
                        "role": (
                            "The creator of a new institution must register as its "
                            "Head Teacher or Coaching Director."
                        )
                    }
                )
            attrs["role"] = expected_role
            return attrs

        if mode == "join" and not institution_id and not institution_code and not class_code:
            raise serializers.ValidationError(
                {
                    "class_code" if role == UserRole.STUDENT else "institution_code": (
                        "Enter the class join code."
                        if role == UserRole.STUDENT
                        else "Enter the institution's join code."
                    )
                }
            )

        if mode == "join" and role == UserRole.STUDENT and institution_code and not class_code:
            raise serializers.ValidationError(
                {"class_code": "Students must join using a Class Code, not the school code."}
            )

        if class_code and role != UserRole.STUDENT:
            raise serializers.ValidationError(
                {"role": "Class codes are only for Student registration."}
            )

        if (institution_id or institution_code or class_code) and role not in (
            UserRole.TEACHER,
            UserRole.AUTHORIZED_STAFF,
            UserRole.STUDENT,
        ):
            raise serializers.ValidationError(
                {"role": ("Only teachers, staff and students may join an " "existing institution.")}
            )

        attrs["role"] = role
        return attrs


class StudentEnrollmentSerializer(serializers.Serializer):
    """Institution setup supplied when approving a student membership."""

    student_id = serializers.CharField(max_length=50)
    academic_year_id = serializers.CharField(max_length=64)
    class_grade_id = serializers.CharField(max_length=64)
    roll_number = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    guardian_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    guardian_phone = serializers.CharField(
        max_length=20, required=False, allow_blank=True, default=""
    )


class MembershipApprovalActionSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    student = StudentEnrollmentSerializer(required=False)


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


# =============================================================================
# Guardian Contacts & Student Links Serializers (M3.6, OCE-68)
# =============================================================================


class GuardianSerializer(serializers.ModelSerializer):
    """Serializer for Guardian contact records (AUTHZ-009, BR-005)."""

    institution_name = serializers.CharField(source="institution.name", read_only=True)

    class Meta:
        model = Guardian
        fields = [
            "id",
            "institution",
            "institution_name",
            "name",
            "phone_number",
            "relationship_label",
            "email",
            "is_active",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "institution", "institution_name", "created_at", "updated_at"]

    def validate_phone_number(self, value):
        return normalize_phone_number(value)


class StudentGuardianSerializer(serializers.ModelSerializer):
    """Serializer for StudentGuardian links."""

    student_name = serializers.CharField(source="student.name", read_only=True)
    student_phone = serializers.CharField(source="student.phone_number", read_only=True)
    guardian_name = serializers.CharField(source="guardian.name", read_only=True)
    guardian_phone = serializers.CharField(source="guardian.phone_number", read_only=True)
    relationship_display = serializers.CharField(source="get_relationship_display", read_only=True)
    guardian = GuardianSerializer(read_only=True)

    class Meta:
        model = StudentGuardian
        fields = [
            "id",
            "institution",
            "student",
            "student_name",
            "student_phone",
            "guardian",
            "guardian_name",
            "guardian_phone",
            "relationship",
            "relationship_display",
            "relationship_label",
            "is_primary",
            "can_receive_sms",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "institution",
            "student",
            "student_name",
            "student_phone",
            "guardian",
            "guardian_name",
            "guardian_phone",
            "relationship_display",
            "created_at",
            "updated_at",
        ]


class LinkStudentGuardianSerializer(serializers.Serializer):
    """Serializer for linking a student to an existing guardian contact."""

    guardian_id = serializers.UUIDField()
    relationship = serializers.ChoiceField(
        choices=GuardianRelationship.choices,
        default=GuardianRelationship.LEGAL_GUARDIAN,
    )
    relationship_label = serializers.CharField(
        max_length=50, required=False, allow_blank=True, default=""
    )
    is_primary = serializers.BooleanField(default=False)
    can_receive_sms = serializers.BooleanField(default=True)


class UpdateStudentGuardianLinkSerializer(serializers.Serializer):
    """Serializer for updating relationship properties on a student-guardian link."""

    relationship = serializers.ChoiceField(
        choices=GuardianRelationship.choices,
        required=False,
    )
    relationship_label = serializers.CharField(max_length=50, required=False, allow_blank=True)
    is_primary = serializers.BooleanField(required=False)
    can_receive_sms = serializers.BooleanField(required=False)
