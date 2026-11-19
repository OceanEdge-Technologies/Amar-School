"""DRF serializers for restricted student documents (OCE-48 / M5.12)."""

from __future__ import annotations

from rest_framework import serializers

from .constants import DocumentType
from .models import StudentDocument


class DocumentFileSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    original_filename = serializers.CharField()
    detected_mime_type = serializers.CharField()
    size_bytes = serializers.IntegerField()


class StudentBriefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    student_id = serializers.CharField()
    name_bn = serializers.CharField()
    name_en = serializers.CharField()
    display_name = serializers.CharField()


class StudentDocumentSerializer(serializers.ModelSerializer):
    student = StudentBriefSerializer(read_only=True)
    file = DocumentFileSerializer(read_only=True)
    uploaded_by_id = serializers.IntegerField(
        source="uploaded_by_membership.user_id", read_only=True
    )
    uploaded_by_name = serializers.CharField(
        source="uploaded_by_membership.user.name", read_only=True
    )

    class Meta:
        model = StudentDocument
        fields = [
            "id",
            "student",
            "document_type",
            "description",
            "file",
            "uploaded_by_id",
            "uploaded_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class StudentDocumentCreateSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()
    document_type = serializers.ChoiceField(choices=DocumentType.choices)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    file = serializers.FileField()


class StudentDocumentUpdateSerializer(serializers.Serializer):
    document_type = serializers.ChoiceField(choices=DocumentType.choices, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
