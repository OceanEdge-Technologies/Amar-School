"""REST API views for class notes (OCE-47 / M5.11)."""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.common.storage.serializers import PresignedDownloadSerializer
from apps.common.storage.services import StorageOperationError
from apps.institutions.models import Institution
from apps.users.permissions import HasInstitutionPermission, PermissionKey, get_active_membership

from .models import Note
from .serializers import NoteCreateSerializer, NoteSerializer, NoteUpdateSerializer
from .services import NoteService

MAX_PAGE_SIZE = 100


def _parse_limit(request, default: int = 50) -> int:
    raw = request.query_params.get("limit")
    return min(int(raw), MAX_PAGE_SIZE) if raw and raw.isdigit() else default


def _parse_offset(request) -> int:
    raw = request.query_params.get("offset")
    return int(raw) if raw and raw.isdigit() else 0


class BaseNoteView(APIView):
    """Resolve tenant context from URL kwargs or X-Institution-ID."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]

    def initial(self, request, *args, **kwargs):
        inst_id = kwargs.get("institution_id")
        if inst_id:
            if str(inst_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(inst_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=inst_id)
        elif not getattr(request, "tenant", None):
            tenant_header = request.headers.get("X-Institution-ID") or request.query_params.get(
                "institution_id"
            )
            if tenant_header:
                if str(tenant_header).isdigit():
                    request.tenant = generics.get_object_or_404(Institution, id=int(tenant_header))
                else:
                    request.tenant = generics.get_object_or_404(Institution, code=tenant_header)
        super().initial(request, *args, **kwargs)

    def get_tenant(self, request) -> Institution:
        tenant = getattr(request, "tenant", None)
        if not tenant:
            raise DRFValidationError({"institution": "Active institution context is required."})
        return tenant

    def get_membership(self, request):
        membership = get_active_membership(request.user, self.get_tenant(request))
        if membership is None:
            raise PermissionDenied("No active membership in this institution.")
        return membership


class NoteListCreateView(BaseNoteView):
    """List or create class notes."""

    method_permissions = {
        "GET": PermissionKey.NOTE_VIEW,
        "POST": PermissionKey.NOTE_CREATE,
    }
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = NoteService.scoped_queryset(tenant, request.user, membership)

        class_id = request.query_params.get("class_id") or request.query_params.get("class_grade")
        if class_id:
            queryset = queryset.filter(academic_class_id=class_id)
        subject_id = request.query_params.get("subject_id") or request.query_params.get("subject")
        if subject_id:
            queryset = queryset.filter(subject_id=subject_id)
        content_type = request.query_params.get("content_type")
        if content_type:
            queryset = queryset.filter(content_type=content_type.upper())

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(academic_class__name__icontains=search)
                | Q(subject__name__icontains=search)
                | Q(created_by_membership__user__name__icontains=search)
            )

        total = queryset.count()
        limit = _parse_limit(request)
        offset = _parse_offset(request)
        page = queryset[offset : offset + limit]
        serializer = NoteSerializer(
            page,
            many=True,
            context={"request": request, "membership": membership},
        )
        return Response({"count": total, "results": serializer.data}, status=status.HTTP_200_OK)

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)

        serializer = NoteCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            note = NoteService.create_note(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                title=data["title"],
                academic_class_id=data["class_id"],
                subject_id=data["subject_id"],
                content_type=data["content_type"],
                description=data.get("description", ""),
                text_content=data.get("text_content", ""),
                uploaded_file=data.get("file"),
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        except StorageOperationError as exc:
            raise DRFValidationError({"file": str(exc)}) from exc

        return Response(
            NoteSerializer(note, context={"request": request, "membership": membership}).data,
            status=status.HTTP_201_CREATED,
        )


class NoteDetailView(BaseNoteView):
    """Read, edit or archive one note."""

    method_permissions = {
        "GET": PermissionKey.NOTE_VIEW,
        "PATCH": PermissionKey.NOTE_CREATE,
        "DELETE": PermissionKey.NOTE_VIEW,
    }

    def _get_note(self, request, note_id) -> Note:
        note = (
            Note.all_objects.filter(institution=self.get_tenant(request), id=note_id)
            .select_related(
                "academic_class",
                "subject",
                "created_by_membership__user",
                "file",
            )
            .first()
        )
        if note is None:
            from rest_framework.exceptions import NotFound

            raise NotFound("Note not found.")
        return note

    def get(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        note = self._get_note(request, id)
        if not NoteService.can_view(note, request.user, membership):
            raise PermissionDenied("You cannot view this note.")
        return Response(
            NoteSerializer(note, context={"request": request, "membership": membership}).data
        )

    def patch(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        note = self._get_note(request, id)
        serializer = NoteUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            note = NoteService.update_note(
                note,
                actor_user=request.user,
                title=data.get("title"),
                description=data.get("description"),
                text_content=data.get("text_content"),
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(
            NoteSerializer(note, context={"request": request, "membership": membership}).data
        )

    def delete(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        note = self._get_note(request, id)
        NoteService.archive_note(
            note,
            actor_user=request.user,
            actor_membership=membership,
            request_id=get_current_request_id() or "",
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class NoteDownloadView(BaseNoteView):
    """Issue a short-lived authorized download URL for a note's private file."""

    required_permission = PermissionKey.NOTE_VIEW

    def get(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        note = (
            Note.all_objects.filter(institution=self.get_tenant(request), id=id)
            .select_related("file")
            .first()
        )
        if note is None:
            from rest_framework.exceptions import NotFound

            raise NotFound("Note not found.")
        if not NoteService.can_view(note, request.user, membership):
            raise PermissionDenied("You cannot download this note.")

        try:
            payload = NoteService.get_download_url(
                note,
                user=request.user,
                membership=membership,
                request=request,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(PresignedDownloadSerializer(payload).data)
