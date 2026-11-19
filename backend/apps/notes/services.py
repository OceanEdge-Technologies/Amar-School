"""Domain services for class notes (OCE-47 / M5.11)."""

from __future__ import annotations

from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import QuerySet
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, Enrollment, Subject
from apps.common.audit.services import record_audit_event
from apps.common.storage.models import FileCategory
from apps.common.storage.services import FileStorageService
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, User, UserRole

from .constants import NoteContentType, NoteVisibility
from .models import Note

LEADERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)


def _note_payload(note: Note) -> dict[str, Any]:
    return {
        "title": note.title,
        "description": note.description,
        "content_type": note.content_type,
        "class_id": str(note.academic_class_id),
        "subject_id": str(note.subject_id),
        "visibility_status": note.visibility_status,
        "file_id": str(note.file_id) if note.file_id else None,
    }


class NoteService:
    """Create, update, archive and authorize class notes."""

    @classmethod
    @transaction.atomic
    def create_note(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        title: str,
        academic_class_id,
        subject_id,
        content_type: str = NoteContentType.TEXT,
        description: str = "",
        text_content: str = "",
        uploaded_file=None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> Note:
        if actor_membership.institution_id != institution.id:
            raise ValidationError(
                {"membership": _("Membership belongs to a different institution.")}
            )
        if actor_membership.role not in (
            UserRole.TEACHER,
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
        ):
            raise PermissionDenied("This role cannot create class notes.")

        clean_title = (title or "").strip()
        if not clean_title:
            raise ValidationError({"title": _("Title is required.")})
        if len(clean_title) > 200:
            raise ValidationError({"title": _("Title cannot exceed 200 characters.")})

        academic_class = AcademicClass.all_objects.filter(
            institution=institution, id=academic_class_id
        ).first()
        if academic_class is None:
            raise ValidationError({"class_id": _("Class does not belong to this institution.")})

        subject = Subject.all_objects.filter(institution=institution, id=subject_id).first()
        if subject is None:
            raise ValidationError({"subject_id": _("Subject does not belong to this institution.")})

        if content_type not in NoteContentType.values:
            raise ValidationError({"content_type": _("Unsupported note content type.")})

        stored_file = None
        if content_type == NoteContentType.TEXT:
            if uploaded_file is not None:
                raise ValidationError({"file": _("Text notes do not accept a file.")})
            if not (text_content or "").strip():
                raise ValidationError(
                    {"text_content": _("Text content is required for text notes.")}
                )
        else:
            if uploaded_file is None:
                raise ValidationError({"file": _("A file is required for PDF and image notes.")})
            if (text_content or "").strip():
                raise ValidationError(
                    {"text_content": _("File notes cannot include text content.")}
                )
            stored_file = FileStorageService.store_file(
                file_obj=uploaded_file,
                institution=institution,
                category=FileCategory.CLASS_NOTE,
                actor_user=actor_user,
                actor_membership=actor_membership,
                description=f"Class note: {clean_title}",
                request_id=request_id,
                ip_address=ip_address,
            )

        note = Note(
            institution=institution,
            academic_class=academic_class,
            subject=subject,
            created_by_membership=actor_membership,
            title=clean_title,
            description=(description or "").strip(),
            content_type=content_type,
            text_content=(text_content or "").strip(),
            file=stored_file,
            visibility_status=NoteVisibility.PUBLISHED,
        )
        note.full_clean()
        note.save()

        record_audit_event(
            action_code="note.create",
            entity_type="note",
            entity_id=str(note.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_note_payload(note),
        )
        return note

    @classmethod
    @transaction.atomic
    def update_note(
        cls,
        note: Note,
        *,
        actor_user: User,
        title: str | None = None,
        description: str | None = None,
        text_content: str | None = None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> Note:
        if note.created_by_membership.user_id != actor_user.id:
            raise PermissionDenied("Only the note author can edit this note.")
        if note.is_archived:
            raise ValidationError({"note": _("Archived notes cannot be edited.")})

        before = _note_payload(note)
        if title is not None:
            clean_title = title.strip()
            if not clean_title:
                raise ValidationError({"title": _("Title is required.")})
            note.title = clean_title[:200]
        if description is not None:
            note.description = description.strip()
        if text_content is not None:
            if note.content_type != NoteContentType.TEXT:
                raise ValidationError(
                    {"text_content": _("Only text notes can update text content.")}
                )
            if not text_content.strip():
                raise ValidationError({"text_content": _("Text content cannot be empty.")})
            note.text_content = text_content.strip()

        note.full_clean()
        note.save()

        record_audit_event(
            action_code="note.update",
            entity_type="note",
            entity_id=str(note.id),
            institution_id=note.institution_id,
            actor_user=actor_user,
            actor_membership=note.created_by_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data=_note_payload(note),
        )
        return note

    @classmethod
    @transaction.atomic
    def archive_note(
        cls,
        note: Note,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> Note:
        if not cls.can_delete(note, actor_user, actor_membership):
            raise PermissionDenied("You cannot delete this note.")
        if note.is_archived:
            return note

        before = _note_payload(note)
        note.visibility_status = NoteVisibility.ARCHIVED
        note.save(update_fields=["visibility_status", "updated_at"])

        record_audit_event(
            action_code="note.archive",
            entity_type="note",
            entity_id=str(note.id),
            institution_id=note.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data=_note_payload(note),
        )
        return note

    # ------------------------------------------------------------------
    # Authorization and scoping
    # ------------------------------------------------------------------

    @classmethod
    def can_delete(
        cls,
        note: Note,
        actor_user: User,
        actor_membership: InstitutionMembership | None,
    ) -> bool:
        if note.created_by_membership.user_id == actor_user.id:
            return True
        return bool(actor_membership and actor_membership.role in LEADERSHIP_ROLES)

    @classmethod
    def student_class_ids(cls, institution: Institution, user: User) -> list:
        return list(
            Enrollment.all_objects.filter(
                institution=institution,
                student=user,
                status=EnrollmentStatus.ACTIVE,
            ).values_list("class_grade_id", flat=True)
        )

    @classmethod
    def scoped_queryset(
        cls,
        institution: Institution,
        user: User,
        membership: InstitutionMembership,
    ) -> QuerySet[Note]:
        queryset = Note.all_objects.filter(
            institution=institution,
            visibility_status=NoteVisibility.PUBLISHED,
        ).select_related(
            "academic_class",
            "subject",
            "created_by_membership__user",
            "file",
        )
        if membership.role == UserRole.STUDENT:
            queryset = queryset.filter(
                academic_class_id__in=cls.student_class_ids(institution, user)
            )
        return queryset

    @classmethod
    def can_view(
        cls,
        note: Note,
        user: User,
        membership: InstitutionMembership,
    ) -> bool:
        if note.visibility_status != NoteVisibility.PUBLISHED:
            return False
        if membership.role == UserRole.STUDENT:
            return note.academic_class_id in cls.student_class_ids(note.institution, user)
        return True

    @classmethod
    def get_download_url(
        cls, note: Note, *, user, membership, request, request_id="", ip_address=None
    ):
        if not note.file_id:
            raise ValidationError({"file": _("This note has no downloadable file.")})
        return FileStorageService.get_presigned_download_url(
            stored_file=note.file,
            actor_user=user,
            actor_membership=membership,
            expires_in=900,
            request=request,
            request_id=request_id,
            ip_address=ip_address,
        )
