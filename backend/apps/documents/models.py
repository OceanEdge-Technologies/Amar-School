"""Restricted student document metadata model (OCE-48 / M5.12).

Derived from:
- D06 Section 8.3 (student_documents)
- D04 Section 6.4 (School-only, Head Teacher deletion gate)
- D44 (private file integration)
"""

from __future__ import annotations

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel

from .constants import DocumentType


class StudentDocument(TenantScopedModel):
    """Institution-scoped metadata record for a restricted student document.

    Invariants:
    - School institutions only (D04 Section 6.4); enforced by services and views.
    - Student, file and uploader membership belong to the same institution.
    - Deletion is soft: metadata and private file are retained for audit.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        "students.StudentProfile",
        on_delete=models.PROTECT,
        related_name="documents",
        verbose_name=_("Student Profile"),
    )
    file = models.ForeignKey(
        "common.StoredFile",
        on_delete=models.PROTECT,
        related_name="student_documents",
        verbose_name=_("Private File"),
    )
    document_type = models.CharField(
        max_length=60,
        choices=DocumentType.choices,
        default=DocumentType.OTHER,
        db_index=True,
    )
    description = models.TextField(blank=True, default="")
    uploaded_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="uploaded_student_documents",
        verbose_name=_("Uploaded By Membership"),
    )
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="deleted_student_documents",
        verbose_name=_("Deleted By Membership"),
    )

    class Meta:
        db_table = "student_documents"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["institution", "student", "created_at"],
                name="idx_student_doc_inst_student",
            ),
            models.Index(
                fields=["institution", "document_type", "is_deleted"],
                name="idx_student_doc_inst_type",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.document_type} for student {self.student_id}"

    def clean(self) -> None:
        super().clean()
        if self.student_id and self.student.institution_id != self.institution_id:
            raise ValidationError({"student": _("Student belongs to a different institution.")})
        if self.file_id and self.file.institution_id != self.institution_id:
            raise ValidationError({"file": _("File belongs to a different institution.")})
        if (
            self.uploaded_by_membership_id
            and self.uploaded_by_membership.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"uploaded_by_membership": _("Membership belongs to a different institution.")}
            )
