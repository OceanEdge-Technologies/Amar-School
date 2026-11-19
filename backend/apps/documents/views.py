"""REST API views for restricted student documents (OCE-48 / M5.12)."""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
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

from .models import StudentDocument
from .serializers import (
    StudentDocumentCreateSerializer,
    StudentDocumentSerializer,
    StudentDocumentUpdateSerializer,
)
from .services import StudentDocumentService

MAX_PAGE_SIZE = 100


def _parse_limit(request, default: int = 50) -> int:
    raw = request.query_params.get("limit")
    return min(int(raw), MAX_PAGE_SIZE) if raw and raw.isdigit() else default


def _parse_offset(request) -> int:
    raw = request.query_params.get("offset")
    return int(raw) if raw and raw.isdigit() else 0


class BaseDocumentView(APIView):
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


class StudentDocumentListCreateView(BaseDocumentView):
    method_permissions = {
        "GET": PermissionKey.STUDENT_DOCUMENT_VIEW,
        "POST": PermissionKey.STUDENT_DOCUMENT_UPLOAD,
    }
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = StudentDocumentService.scoped_queryset(tenant, membership)

        student_param = request.query_params.get("student_id") or request.query_params.get(
            "student"
        )
        if student_param:
            queryset = queryset.filter(student_id=student_param)
        document_type = request.query_params.get("document_type")
        if document_type:
            queryset = queryset.filter(document_type=document_type.upper())

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(student__student_id__icontains=search)
                | Q(student__name_bn__icontains=search)
                | Q(student__name_en__icontains=search)
                | Q(document_type__icontains=search)
                | Q(description__icontains=search)
                | Q(file__original_filename__icontains=search)
            )

        total = queryset.count()
        limit = _parse_limit(request)
        offset = _parse_offset(request)
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": StudentDocumentSerializer(page, many=True).data},
            status=status.HTTP_200_OK,
        )

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        serializer = StudentDocumentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            document = StudentDocumentService.create_document(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                student_id=data["student_id"],
                document_type=data["document_type"],
                description=data.get("description", ""),
                uploaded_file=data["file"],
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        except StorageOperationError as exc:
            raise DRFValidationError({"file": str(exc)}) from exc

        return Response(StudentDocumentSerializer(document).data, status=status.HTTP_201_CREATED)


class StudentDocumentDetailView(BaseDocumentView):
    method_permissions = {
        "GET": PermissionKey.STUDENT_DOCUMENT_VIEW,
        "PATCH": PermissionKey.STUDENT_DOCUMENT_UPLOAD,
        "DELETE": PermissionKey.STUDENT_DOCUMENT_DELETE,
    }

    def _get_document(self, request, document_id) -> StudentDocument:
        document = (
            StudentDocument.all_objects.filter(institution=self.get_tenant(request), id=document_id)
            .select_related("student", "file", "uploaded_by_membership__user")
            .first()
        )
        if document is None:
            raise NotFound("Document not found.")
        return document

    def get(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        document = self._get_document(request, id)
        if not StudentDocumentService.can_view(document, membership):
            raise PermissionDenied("You cannot view this document.")
        StudentDocumentService.record_view(
            document,
            actor_user=request.user,
            actor_membership=membership,
            access="metadata",
            request_id=get_current_request_id() or "",
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        return Response(StudentDocumentSerializer(document).data)

    def patch(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        document = self._get_document(request, id)
        serializer = StudentDocumentUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            document = StudentDocumentService.update_document(
                document,
                actor_user=request.user,
                actor_membership=membership,
                document_type=data.get("document_type"),
                description=data.get("description"),
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(StudentDocumentSerializer(document).data)

    def delete(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        document = self._get_document(request, id)
        StudentDocumentService.delete_document(
            document,
            actor_user=request.user,
            actor_membership=membership,
            request_id=get_current_request_id() or "",
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class StudentDocumentDownloadView(BaseDocumentView):
    required_permission = PermissionKey.STUDENT_DOCUMENT_VIEW

    def get(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        document = (
            StudentDocument.all_objects.filter(institution=self.get_tenant(request), id=id)
            .select_related("file", "institution")
            .first()
        )
        if document is None:
            raise NotFound("Document not found.")
        if not StudentDocumentService.can_view(document, membership):
            raise PermissionDenied("You cannot download this document.")

        payload = StudentDocumentService.get_download_url(
            document,
            user=request.user,
            membership=membership,
            request=request,
            request_id=get_current_request_id() or "",
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        return Response(PresignedDownloadSerializer(payload).data)
