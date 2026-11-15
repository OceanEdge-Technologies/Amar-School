"""Secure storage views and REST API endpoints (M4.2, OCE-72).

Endpoints:
- Direct local download: /api/v1/media/private/<path> (HMAC signed & expiring)
- File listing: GET /api/v1/institutions/<institution_id>/files/
- File upload: POST /api/v1/institutions/<institution_id>/files/upload/
- File metadata: GET /api/v1/institutions/<institution_id>/files/<id>/
- File deletion: DELETE /api/v1/institutions/<institution_id>/files/<id>/
- Presigned download: GET /api/v1/institutions/<institution_id>/files/<id>/download/
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

from django.conf import settings
from django.core.exceptions import ValidationError
from django.http import FileResponse, Http404, HttpResponseForbidden
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.common.ratelimit import FileUploadRateThrottle
from apps.institutions.models import Institution
from apps.users.models import UserRole
from apps.users.permissions import (
    IsActiveTenantMember,
    PermissionKey,
    get_active_membership,
    has_institution_permission,
)

from .local import LocalStorageAdapter
from .models import FileCategory, StoredFile
from .serializers import (
    FileUploadSerializer,
    PresignedDownloadSerializer,
    StoredFileSerializer,
)
from .services import (
    FileStorageService,
    StorageFileNotFoundError,
    StorageOperationError,
)

logger = logging.getLogger("apps.common.storage")


def private_file_download_view(request, file_path: str):
    """Serve a local private file only if HMAC signature is valid and unexpired."""
    try:
        expires_at = int(request.GET.get("expires", 0))
    except (TypeError, ValueError):
        return HttpResponseForbidden("Invalid or missing expiration timestamp.")

    signature = request.GET.get("sig", "")
    if not signature:
        return HttpResponseForbidden("Missing authorization signature.")

    clean_path = os.path.normpath(file_path).lstrip("/")
    if not LocalStorageAdapter.verify_signature(clean_path, expires_at, signature):
        return HttpResponseForbidden("Invalid or expired download link.")

    base_dir = Path(getattr(settings, "PRIVATE_MEDIA_ROOT", settings.BASE_DIR / "private_media"))
    target = (base_dir / clean_path).resolve()

    if not str(target).startswith(str(base_dir.resolve())) or not target.is_file():
        raise Http404("File not found.")

    filename = request.GET.get("filename", target.name)
    response = FileResponse(open(target, "rb"), as_attachment=True, filename=filename)
    response["Cache-Control"] = "private, no-cache, no-store, must-revalidate"
    return response


class BaseStorageTenantView(APIView):
    """Base API view providing tenant context resolution and active membership enforcement."""

    permission_classes = [IsAuthenticated, IsActiveTenantMember]

    def initial(self, request, *args, **kwargs):
        inst_id = kwargs.get("institution_id")
        if inst_id:
            if str(inst_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(inst_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=inst_id)
        super().initial(request, *args, **kwargs)


class StoredFileListView(BaseStorageTenantView):
    """List stored private files for the active institution."""

    def get(self, request, institution_id):
        tenant = request.tenant
        category = request.query_params.get("category")

        can_view_restricted = has_institution_permission(
            request.user, PermissionKey.STUDENT_DOCUMENT_VIEW, tenant
        )
        can_view_notes = has_institution_permission(request.user, PermissionKey.NOTE_VIEW, tenant)

        qs = StoredFile.all_objects.filter(institution=tenant, is_deleted=False)

        if category:
            if category == FileCategory.RESTRICTED_DOCUMENT:
                if not can_view_restricted:
                    raise PermissionDenied("Permission denied for restricted student documents.")
                qs = qs.filter(file_category=FileCategory.RESTRICTED_DOCUMENT)
            elif category == FileCategory.CLASS_NOTE:
                if not can_view_notes:
                    raise PermissionDenied("Permission denied for class notes.")
                qs = qs.filter(file_category=FileCategory.CLASS_NOTE)
            else:
                qs = qs.filter(file_category=category)
        else:
            # Enforce server-side role filtering when no category specified
            allowed_categories = [FileCategory.GENERAL]
            if can_view_restricted:
                allowed_categories.append(FileCategory.RESTRICTED_DOCUMENT)
            if can_view_notes:
                allowed_categories.append(FileCategory.CLASS_NOTE)
            qs = qs.filter(file_category__in=allowed_categories)

        serializer = StoredFileSerializer(qs[:100], many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class StoredFileUploadView(BaseStorageTenantView):
    """Upload a private file, enforce validation, and store securely."""

    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [FileUploadRateThrottle]

    def post(self, request, institution_id):
        tenant = request.tenant
        serializer = FileUploadSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        file_obj = serializer.validated_data["file"]
        category = serializer.validated_data.get("file_category", FileCategory.GENERAL)
        description = serializer.validated_data.get("description", "")

        membership = get_active_membership(request.user, tenant)
        if not membership:
            raise PermissionDenied("Active institution membership required.")

        # Check authorization per category (D04 Section 5 & 6)
        if category == FileCategory.RESTRICTED_DOCUMENT:
            if not has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_UPLOAD, tenant
            ):
                raise PermissionDenied("Permission denied to upload restricted student documents.")
        elif category == FileCategory.CLASS_NOTE:
            if not has_institution_permission(request.user, PermissionKey.NOTE_CREATE, tenant):
                raise PermissionDenied("Permission denied to upload class notes.")
        else:
            # General category: Teacher, Head Teacher, Coaching Director, Authorized Staff
            if membership.role not in (
                UserRole.HEAD_TEACHER,
                UserRole.TEACHER,
                UserRole.COACHING_DIRECTOR,
                UserRole.AUTHORIZED_STAFF,
            ):
                raise PermissionDenied("Permission denied to upload general files.")

        request_id = get_current_request_id() or ""
        ip_addr = request.META.get("REMOTE_ADDR")

        try:
            stored_file = FileStorageService.store_file(
                file_obj=file_obj,
                institution=tenant,
                category=category,
                actor_user=request.user,
                actor_membership=membership,
                description=description,
                original_filename=getattr(file_obj, "name", None),
                request_id=request_id,
                ip_address=ip_addr,
            )
        except ValidationError as exc:
            return Response(
                {"detail": exc.message if hasattr(exc, "message") else str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except StorageOperationError as exc:
            return Response(
                {"detail": f"Storage backend error: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        output_serializer = StoredFileSerializer(stored_file)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


class StoredFileDetailView(BaseStorageTenantView):
    """Retrieve metadata or soft-delete a private file."""

    def _get_file(self, tenant: Institution, file_id: str) -> StoredFile:
        file_record = StoredFile.all_objects.filter(
            institution=tenant,
            id=file_id,
            is_deleted=False,
        ).first()
        if not file_record:
            raise Http404("File not found.")
        return file_record

    def get(self, request, institution_id, id):
        tenant = request.tenant
        file_record = self._get_file(tenant, id)

        # Check view permissions
        if file_record.file_category == FileCategory.RESTRICTED_DOCUMENT:
            if not has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_VIEW, tenant, obj=file_record
            ):
                raise PermissionDenied("Permission denied for restricted student documents.")
        elif file_record.file_category == FileCategory.CLASS_NOTE:
            if not has_institution_permission(
                request.user, PermissionKey.NOTE_VIEW, tenant, obj=file_record
            ):
                raise PermissionDenied("Permission denied for class notes.")

        serializer = StoredFileSerializer(file_record)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, institution_id, id):
        tenant = request.tenant
        file_record = self._get_file(tenant, id)
        membership = get_active_membership(request.user, tenant)

        # Check delete permissions (D04 Section 6.4: PERM-T012, PERM-T013, PERM-T014)
        if file_record.file_category == FileCategory.RESTRICTED_DOCUMENT:
            if not has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_DELETE, tenant, obj=file_record
            ):
                raise PermissionDenied(
                    "Only the Head Teacher is permitted to delete restricted student documents."
                )
        else:
            # Class note or general: Head Teacher, Coaching Director, or uploader
            is_privileged = membership and membership.role in (
                UserRole.HEAD_TEACHER,
                UserRole.COACHING_DIRECTOR,
            )
            is_owner = file_record.uploaded_by_id is not None and int(
                file_record.uploaded_by_id
            ) == int(request.user.id)
            if not (is_privileged or is_owner):
                raise PermissionDenied("Permission denied to delete this file.")

        request_id = get_current_request_id() or ""
        ip_addr = request.META.get("REMOTE_ADDR")

        FileStorageService.soft_delete_file(
            stored_file=file_record,
            actor_user=request.user,
            actor_membership=membership,
            request_id=request_id,
            ip_address=ip_addr,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class StoredFileDownloadView(BaseStorageTenantView):
    """Generate time-limited (15-min) presigned download URL."""

    def get(self, request, institution_id, id):
        tenant = request.tenant
        file_record = StoredFile.all_objects.filter(
            institution=tenant,
            id=id,
            is_deleted=False,
        ).first()
        if not file_record:
            raise Http404("File not found.")

        # Check view permissions
        if file_record.file_category == FileCategory.RESTRICTED_DOCUMENT:
            if not has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_VIEW, tenant, obj=file_record
            ):
                raise PermissionDenied("Permission denied for restricted student documents.")
        elif file_record.file_category == FileCategory.CLASS_NOTE:
            if not has_institution_permission(
                request.user, PermissionKey.NOTE_VIEW, tenant, obj=file_record
            ):
                raise PermissionDenied("Permission denied for class notes.")

        membership = get_active_membership(request.user, tenant)
        request_id = get_current_request_id() or ""
        ip_addr = request.META.get("REMOTE_ADDR")

        try:
            download_data = FileStorageService.get_presigned_download_url(
                stored_file=file_record,
                actor_user=request.user,
                actor_membership=membership,
                expires_in=900,
                request=request,
                request_id=request_id,
                ip_address=ip_addr,
            )
        except StorageFileNotFoundError as exc:
            raise Http404(str(exc)) from exc

        serializer = PresignedDownloadSerializer(download_data)
        return Response(serializer.data, status=status.HTTP_200_OK)
