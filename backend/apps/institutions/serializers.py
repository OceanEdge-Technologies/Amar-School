"""Serializers for Institution tenant models."""

from pathlib import Path

from rest_framework import serializers

from .models import Institution, InstitutionType

MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024
ALLOWED_LOGO_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}


def validate_logo_file(file):
    """Validate uploaded institution logo file size, extension, and content type."""
    if file is None:
        return file
    ext = Path(getattr(file, "name", "") or "").suffix.lower()
    if ext not in ALLOWED_LOGO_EXTENSIONS:
        raise serializers.ValidationError("Logo must be a PNG, JPG, JPEG, WEBP, or SVG image.")
    size = getattr(file, "size", None)
    if size is not None and size > MAX_LOGO_SIZE_BYTES:
        raise serializers.ValidationError("Logo file size must not exceed 2 MB.")
    content_type = getattr(file, "content_type", "") or ""
    if content_type and not content_type.startswith("image/"):
        raise serializers.ValidationError("Logo must be a valid image file.")
    return file


class InstitutionSerializer(serializers.ModelSerializer):
    institution_type_display = serializers.CharField(
        source="get_institution_type_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    logo_url = serializers.SerializerMethodField()

    class Meta:
        model = Institution
        fields = [
            "id",
            "name",
            "code",
            "institution_type",
            "institution_type_display",
            "status",
            "status_display",
            "contact_phone",
            "contact_email",
            "address",
            "eiin_or_reg_no",
            "logo",
            "logo_url",
            "settings",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "logo_url", "created_at", "updated_at"]

    def get_logo_url(self, obj: Institution) -> str | None:
        if obj.logo:
            return obj.logo.url
        return None

    def validate_logo(self, value):
        return validate_logo_file(value)

    def validate_code(self, value):
        code = value.strip().lower()
        if not code.replace("-", "").isalnum():
            raise serializers.ValidationError(
                "Code must contain only lowercase alphanumeric characters and hyphens."
            )
        return code


class InstitutionOnboardSerializer(serializers.Serializer):
    """Create the first institution for a leadership account after sign-up."""

    name = serializers.CharField(max_length=255, min_length=2)
    institution_type = serializers.ChoiceField(
        choices=InstitutionType.choices, default=InstitutionType.SCHOOL
    )
    code = serializers.SlugField(max_length=50, required=False, allow_blank=True, default="")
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

    def validate_code(self, value):
        code = value.strip().lower()
        if code and not code.replace("-", "").isalnum():
            raise serializers.ValidationError(
                "Code must contain only lowercase alphanumeric characters and hyphens."
            )
        if code and Institution.objects.filter(code=code).exists():
            raise serializers.ValidationError("An institution with this code already exists.")
        return code


class PublicInstitutionSerializer(serializers.ModelSerializer):
    """Minimal, privacy-safe directory entry for the registration screen.

    Only active tenants and only public identification fields. Contact details,
    settings and status history are never exposed anonymously.
    """

    institution_type_display = serializers.CharField(
        source="get_institution_type_display", read_only=True
    )

    class Meta:
        model = Institution
        fields = ["id", "name", "institution_type", "institution_type_display"]
        read_only_fields = fields


class JoinCodeInstitutionSerializer(serializers.ModelSerializer):
    """Minimal, privacy-safe lookup response when joining via school code."""

    institution_type_display = serializers.CharField(
        source="get_institution_type_display", read_only=True
    )
    logo_url = serializers.SerializerMethodField()

    class Meta:
        model = Institution
        fields = [
            "id",
            "name",
            "code",
            "institution_type",
            "institution_type_display",
            "logo_url",
        ]
        read_only_fields = fields

    def get_logo_url(self, obj: Institution) -> str | None:
        if obj.logo:
            return obj.logo.url
        return None
