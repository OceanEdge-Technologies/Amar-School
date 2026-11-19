"""DRF serializers for class notes (OCE-47 / M5.11)."""

from __future__ import annotations

from rest_framework import serializers

from .constants import NoteContentType
from .models import Note


class NoteFileSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    original_filename = serializers.CharField()
    detected_mime_type = serializers.CharField()
    size_bytes = serializers.IntegerField()


class NoteSerializer(serializers.ModelSerializer):
    class_id = serializers.UUIDField(source="academic_class_id", read_only=True)
    class_name = serializers.CharField(source="academic_class.name", read_only=True)
    subject_id = serializers.UUIDField(read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    created_by_id = serializers.IntegerField(source="created_by_membership.user_id", read_only=True)
    created_by_name = serializers.CharField(
        source="created_by_membership.user.name", read_only=True
    )
    file = serializers.SerializerMethodField()
    can_edit = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = Note
        fields = [
            "id",
            "title",
            "description",
            "content_type",
            "text_content",
            "class_id",
            "class_name",
            "subject_id",
            "subject_name",
            "created_by_id",
            "created_by_name",
            "file",
            "visibility_status",
            "can_edit",
            "can_delete",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def _membership(self):
        return self.context.get("membership")

    def get_file(self, obj: Note):
        if not obj.file_id:
            return None
        return NoteFileSerializer(obj.file).data

    def get_can_edit(self, obj: Note) -> bool:
        membership = self._membership()
        return bool(
            membership
            and obj.created_by_membership_id == membership.id
            and obj.visibility_status == "PUBLISHED"
        )

    def get_can_delete(self, obj: Note) -> bool:
        from .services import NoteService

        membership = self._membership()
        request = self.context.get("request")
        if not membership or not request:
            return False
        return NoteService.can_delete(obj, request.user, membership)


class NoteCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    class_id = serializers.UUIDField()
    subject_id = serializers.UUIDField()
    content_type = serializers.ChoiceField(
        choices=NoteContentType.choices,
        default=NoteContentType.TEXT,
    )
    description = serializers.CharField(required=False, allow_blank=True, default="")
    text_content = serializers.CharField(required=False, allow_blank=True, default="")
    file = serializers.FileField(required=False, allow_null=True)


class NoteUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    text_content = serializers.CharField(required=False, allow_blank=True)
