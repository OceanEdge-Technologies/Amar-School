"""Serializers for Institution tenant models."""

from rest_framework import serializers

from .models import Institution


class InstitutionSerializer(serializers.ModelSerializer):
    institution_type_display = serializers.CharField(
        source="get_institution_type_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)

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
            "settings",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        code = value.strip().lower()
        if not code.replace("-", "").isalnum():
            raise serializers.ValidationError(
                "Code must contain only lowercase alphanumeric characters and hyphens."
            )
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
