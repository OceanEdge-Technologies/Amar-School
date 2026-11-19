"""Domain services for restricted student documents (OCE-48 / M5.12)."""

from __future__ import annotations

from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import QuerySet
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.common.audit.services import record_audit_event
from apps.common.storage.models import FileCategory
from apps.common.storage.services import FileStorageService
from apps.institutions.models import Institution, InstitutionType
from apps.students.models import StudentProfile
from apps.users.models import InstitutionMembership, User, UserRole

from .constants import DocumentType
from .models import StudentDocument

VIEW_ROLES = (UserRole.HEAD_TEACHER, UserRole.AUTHORIZED_STAFF)
UPLOAD_ROLES = (UserRole.HEAD_TEACHER, UserRole.AUTHORIZED_STAFF)
DELETE_ROLES = (UserRole.HEAD_TEACHER,)


def _document_payload(document: StudentDocument) -> dict[str, Any]:
    return {
        "student_id": str(document.student_id),
        "document_type": document.document_type,
        "description": document.description,
        "file_id": str(document.file_id),
        "is_deleted": document.is_deleted,
    }


def _assert_school(institution: Institution) -> None:
    if institution.institution_type != InstitutionType.SCHOOL:
        raise PermissionDenied(
            "Restricted student documents are available for school institutions only."
        )


class StudentDocumentService:
    """Create, update, soft-delete and authorize restricted student documents."""

    @classmethod
    @transaction.atomic
    def create_document(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        student_id,
        document_type: str,
        description: str = "",
        uploaded_file=None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> StudentDocument:
        _assert_school(institution)
        if actor_membership.institution_id != institution.id:
            raise ValidationError(
                {"membership": _("Membership belongs to a different institution.")}
            )
        if actor_membership.role not in UPLOAD_ROLES:
            raise PermissionDenied("This role cannot upload student documents.")
        if document_type not in DocumentType.values:
            raise ValidationError({"document_type": _("Unsupported document type.")})
        if uploaded_file is None:
            raise ValidationError({"file": _("A file is required.")})

        student = StudentProfile.all_objects.filter(institution=institution, id=student_id).first()
        if student is None:
            raise ValidationError({"student_id": _("Student does not belong to this institution.")})
        if student.is_archived:
            raise ValidationError(
                {"student_id": _("Archived students cannot receive new documents.")}
            )

        stored_file = FileStorageService.store_file(
            file_obj=uploaded_file,
            institution=institution,
            category=FileCategory.RESTRICTED_DOCUMENT,
            actor_user=actor_user,
            actor_membership=actor_membership,
            description=f"Student document: {student.student_id}",
            request_id=request_id,
            ip_address=ip_address,
        )

        document = StudentDocument(
            institution=institution,
            student=student,
            file=stored_file,
            document_type=document_type,
            description=(description or "").strip(),
            uploaded_by_membership=actor_membership,
        )
        document.full_clean()
        document.save()

        record_audit_event(
            action_code="student_document.create",
            entity_type="student_document",
            entity_id=str(document.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_document_payload(document),
        )
        return document

    @classmethod
    @transaction.atomic
    def update_document(
        cls,
        document: StudentDocument,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        document_type: str | None = None,
        description: str | None = None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> StudentDocument:
        _assert_school(document.institution)
        if actor_membership.role not in UPLOAD_ROLES:
            raise PermissionDenied("This role cannot update student documents.")
        is_uploader = document.uploaded_by_membership.user_id == actor_user.id
        if not is_uploader and actor_membership.role not in DELETE_ROLES:
            raise PermissionDenied("Only the uploader or Head Teacher can update this document.")

        before = _document_payload(document)
        if document_type is not None:
            if document_type not in DocumentType.values:
                raise ValidationError({"document_type": _("Unsupported document type.")})
            document.document_type = document_type
        if description is not None:
            document.description = description.strip()
        document.full_clean()
        document.save()

        record_audit_event(
            action_code="student_document.update",
            entity_type="student_document",
            entity_id=str(document.id),
            institution_id=document.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data=_document_payload(document),
        )
        return document

    @classmethod
    @transaction.atomic
    def delete_document(
        cls,
        document: StudentDocument,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> StudentDocument:
        _assert_school(document.institution)
        if actor_membership.role not in DELETE_ROLES:
            raise PermissionDenied("Only the Head Teacher can delete student documents.")
        if document.is_deleted:
            return document

        before = _document_payload(document)
        document.is_deleted = True
        document.deleted_at = timezone.now()
        document.deleted_by_membership = actor_membership
        document.save(
            update_fields=["is_deleted", "deleted_at", "deleted_by_membership", "updated_at"]
        )

        FileStorageService.soft_delete_file(
            stored_file=document.file,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
        )

        record_audit_event(
            action_code="student_document.delete",
            entity_type="student_document",
            entity_id=str(document.id),
            institution_id=document.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data=_document_payload(document),
        )
        return document

    # ------------------------------------------------------------------
    # Authorization
    # ------------------------------------------------------------------

    @classmethod
    def can_view(cls, document: StudentDocument, membership: InstitutionMembership) -> bool:
        if document.is_deleted:
            return False
        if document.institution.institution_type != InstitutionType.SCHOOL:
            return False
        return membership.role in VIEW_ROLES

    @classmethod
    def scoped_queryset(
        cls, institution: Institution, membership: InstitutionMembership
    ) -> QuerySet[StudentDocument]:
        _assert_school(institution)
        if membership.role not in VIEW_ROLES:
            raise PermissionDenied("This role cannot view student documents.")
        return (
            StudentDocument.all_objects.filter(institution=institution, is_deleted=False)
            .select_related("student", "file", "uploaded_by_membership__user")
            .order_by("-created_at")
        )

    @classmethod
    def record_view(
        cls,
        document: StudentDocument,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        access: str,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> None:
        """Audit access to a restricted student document (OCE-56 / D08).

        ``access`` is a narrow label such as ``metadata`` or ``download``. The
        payload intentionally excludes filenames, descriptions and file keys.
        """
        if not cls.can_view(document, actor_membership):
            raise PermissionDenied("You cannot view this document.")
        record_audit_event(
            action_code="student_document.viewed",
            entity_type="student_document",
            entity_id=str(document.id),
            institution_id=document.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            metadata={
                "access": access,
                "document_type": document.document_type,
                "student_id": str(document.student_id),
            },
        )

    @classmethod
    def get_download_url(
        cls,
        document: StudentDocument,
        *,
        user: User,
        membership: InstitutionMembership,
        request,
        request_id: str = "",
        ip_address: str | None = None,
    ):
        if not cls.can_view(document, membership):
            raise PermissionDenied("You cannot download this document.")
        payload = FileStorageService.get_presigned_download_url(
            stored_file=document.file,
            actor_user=user,
            actor_membership=membership,
            expires_in=900,
            request=request,
            request_id=request_id,
            ip_address=ip_address,
        )
        cls.record_view(
            document,
            actor_user=user,
            actor_membership=membership,
            access="download",
            request_id=request_id,
            ip_address=ip_address,
        )
        return payload
