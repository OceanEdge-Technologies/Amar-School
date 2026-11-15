"""Data models for private file storage and metadata tracking (M4.2, OCE-72).

Derived from D06 (Section 8.1), D08 (Section 7), and D15.
"""

from __future__ import annotations

import uuid
from typing import Any

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.context import get_current_tenant_id
from apps.institutions.models import TenantManager, TenantQuerySet, TenantScopedModel


class FileCategory(models.TextChoices):
    """Classification of stored private files."""

    CLASS_NOTE = "class_note", _("Class Note")
    RESTRICTED_DOCUMENT = "restricted_document", _("Restricted Student Document")
    GENERAL = "general", _("General Attachment")


class StoredFileQuerySet(TenantQuerySet):
    """QuerySet for StoredFile enforcing tenant isolation and soft-delete scoping."""

    def active(self):
        """Query non-deleted active files."""
        return self.filter(is_deleted=False)

    def deleted(self):
        """Query soft-deleted files awaiting cleanup."""
        return self.filter(is_deleted=True)

    def category(self, cat: str):
        """Filter by file category."""
        return self.filter(file_category=cat)


class StoredFileManager(TenantManager.from_queryset(StoredFileQuerySet)):
    """Default manager for StoredFile.

    Enforces active tenant scoping and automatically filters out soft-deleted files.
    """

    def get_queryset(self):
        tenant_id = get_current_tenant_id()
        qs = super().get_queryset()
        if tenant_id is not None:
            return qs.filter(institution_id=tenant_id, is_deleted=False)
        return qs.none()

    def with_deleted(self):
        """Access tenant files including soft-deleted ones."""
        tenant_id = get_current_tenant_id()
        if tenant_id is not None:
            return self.model.all_objects.filter(institution_id=tenant_id)
        return self.model.all_objects.none()


class StoredFile(TenantScopedModel):
    """Metadata record for private objects stored in local disk or S3 (D06 Section 8.1).

    Raw storage keys are never exposed in client API responses. Every download
    is authorized server-side before issuing an expiring signed or presigned URL.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    storage_key = models.CharField(
        max_length=500,
        unique=True,
        db_index=True,
        help_text=_("Opaque server-side storage path/key. Never exposed publicly."),
    )
    original_filename = models.CharField(
        max_length=255,
        help_text=_("Sanitized display name of the uploaded file."),
    )
    file_category = models.CharField(
        max_length=50,
        choices=FileCategory.choices,
        default=FileCategory.GENERAL,
        db_index=True,
    )
    detected_mime_type = models.CharField(
        max_length=150,
        help_text=_("Server-verified MIME type."),
    )
    size_bytes = models.PositiveBigIntegerField(
        help_text=_("Exact file size in bytes."),
    )
    checksum_sha256 = models.CharField(
        max_length=64,
        blank=True,
        null=True,
        db_index=True,
        help_text=_("SHA-256 integrity hash."),
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_files",
    )
    uploaded_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_files",
    )
    description = models.TextField(blank=True, default="")
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="deleted_files",
    )

    objects = StoredFileManager()
    all_objects = models.Manager.from_queryset(StoredFileQuerySet)()

    class Meta:
        db_table = "stored_files"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["institution", "file_category", "created_at"],
                name="idx_stored_files_cat_created",
            ),
            models.Index(
                fields=["institution", "is_deleted", "created_at"],
                name="idx_stored_files_del_created",
            ),
        ]

    def __str__(self) -> str:
        return f"StoredFile {self.id} ({self.original_filename}) [{self.file_category}]"

    def soft_delete(self, user: Any = None) -> None:
        """Mark record as soft-deleted."""
        self.is_deleted = True
        self.deleted_at = timezone.now()
        if user and getattr(user, "is_authenticated", False):
            self.deleted_by = user
        self.save(update_fields=["is_deleted", "deleted_at", "deleted_by", "updated_at"])
