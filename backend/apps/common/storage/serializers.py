"""Serializers for private file storage operations (M4.2, OCE-72).

Enforces:
- Public/client serialization NEVER exposes raw server storage paths.
- File upload serialization validates category choice and required file payload.
"""

from __future__ import annotations

from rest_framework import serializers

from .models import FileCategory, StoredFile


class StoredFileSerializer(serializers.ModelSerializer):
    """Public metadata serializer for private files.

    Security Invariant: The internal storage_key is intentionally excluded.
    """

    uploaded_by_id = serializers.IntegerField(source="uploaded_by.id", read_only=True)
    uploaded_by_phone = serializers.CharField(source="uploaded_by.phone_number", read_only=True)

    class Meta:
        model = StoredFile
        fields = [
            "id",
            "original_filename",
            "file_category",
            "detected_mime_type",
            "size_bytes",
            "checksum_sha256",
            "description",
            "uploaded_by_id",
            "uploaded_by_phone",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class FileUploadSerializer(serializers.Serializer):
    """Input serializer for uploading a private file."""

    file = serializers.FileField(required=True)
    file_category = serializers.ChoiceField(
        choices=FileCategory.choices,
        default=FileCategory.GENERAL,
        required=False,
    )
    description = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        default="",
    )


class PresignedDownloadSerializer(serializers.Serializer):
    """Output serializer for presigned download URL responses."""

    file_id = serializers.UUIDField()
    download_url = serializers.CharField()
    expires_in = serializers.IntegerField()
    expires_at = serializers.DateTimeField()
    original_filename = serializers.CharField()
    file_category = serializers.CharField()
    size_bytes = serializers.IntegerField()
