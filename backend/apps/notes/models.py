"""Class note domain model (OCE-47 / M5.11).

Derived from:
- D05 Section 7 (BR-NT-001..007)
- D06 Section 8.2 (notes)
- D44 (private file integration)
"""

from __future__ import annotations

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel

from .constants import NoteContentType, NoteVisibility


class Note(TenantScopedModel):
    """Institution-scoped class/subject note with optional private file (D06 8.2).

    Invariants:
    - Class, subject, creator membership and file belong to the same institution.
    - Text notes store ``text_content`` and no file; PDF/image notes store a file
      and no text body.
    - Archiving hides the note without deleting the private file (BR-NT-007).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    academic_class = models.ForeignKey(
        "academic.AcademicClass",
        on_delete=models.PROTECT,
        related_name="notes",
        db_column="class_id",
        verbose_name=_("Class / Batch"),
    )
    subject = models.ForeignKey(
        "academic.Subject",
        on_delete=models.PROTECT,
        related_name="notes",
        verbose_name=_("Subject"),
    )
    created_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="created_notes",
        verbose_name=_("Created By Membership"),
    )
    title = models.CharField(max_length=200, db_index=True)
    description = models.TextField(blank=True, default="")
    content_type = models.CharField(
        max_length=20,
        choices=NoteContentType.choices,
        default=NoteContentType.TEXT,
        db_index=True,
    )
    text_content = models.TextField(blank=True, default="")
    file = models.ForeignKey(
        "common.StoredFile",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="notes",
        verbose_name=_("Private File"),
    )
    visibility_status = models.CharField(
        max_length=20,
        choices=NoteVisibility.choices,
        default=NoteVisibility.PUBLISHED,
        db_index=True,
    )

    class Meta:
        db_table = "notes"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(content_type=NoteContentType.TEXT)
                    & models.Q(file__isnull=True)
                    & ~models.Q(text_content="")
                )
                | (
                    models.Q(content_type__in=[NoteContentType.PDF, NoteContentType.IMAGE])
                    & models.Q(file__isnull=False)
                ),
                name="note_content_consistency",
            ),
        ]
        indexes = [
            models.Index(
                fields=[
                    "institution",
                    "academic_class",
                    "subject",
                    "visibility_status",
                    "created_at",
                ],
                name="idx_note_inst_class_subject",
            ),
            models.Index(fields=["institution", "visibility_status"], name="idx_note_inst_status"),
        ]

    def __str__(self) -> str:
        return self.title

    def clean(self) -> None:
        super().clean()
        if self.academic_class_id and self.academic_class.institution_id != self.institution_id:
            raise ValidationError(
                {"academic_class": _("Class belongs to a different institution.")}
            )
        if self.subject_id and self.subject.institution_id != self.institution_id:
            raise ValidationError({"subject": _("Subject belongs to a different institution.")})
        if (
            self.created_by_membership_id
            and self.created_by_membership.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"created_by_membership": _("Membership belongs to a different institution.")}
            )
        if self.file_id and self.file.institution_id != self.institution_id:
            raise ValidationError({"file": _("File belongs to a different institution.")})

    @property
    def is_archived(self) -> bool:
        return self.visibility_status == NoteVisibility.ARCHIVED

    @property
    def creator(self):
        return self.created_by_membership.user if self.created_by_membership_id else None
