"""REST API views for Teacher Profiles and Teacher-Subject Assignments (OCE-39 / M5.3).

Derived from:
- D49 (profile contract), D50 (permissions), D52 (audit), D54 (API contract)
"""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.academic.serializers import SubjectSerializer
from apps.api.logging import get_current_request_id
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, UserRole
from apps.users.permissions import HasInstitutionPermission, PermissionKey, get_active_membership

from .import_service import TeacherImportService
from .models import TeacherProfile
from .serializers import (
    SubjectAssignmentSerializer,
    TeacherCreateSerializer,
    TeacherDirectorySerializer,
    TeacherProfileSerializer,
    TeacherUpdateSerializer,
)
from .services import TeacherService

STAFF_ROLES = (
    UserRole.TEACHER,
    UserRole.HEAD_TEACHER,
    UserRole.COACHING_DIRECTOR,
    UserRole.AUTHORIZED_STAFF,
)

IMMUTABLE_UPDATE_FIELDS = {
    "phone_number",
    "role",
    "status",
    "membership",
    "membership_id",
    "institution",
    "institution_id",
    "user",
    "user_id",
}

MAX_PAGE_SIZE = 100


def _parse_limit(request, default: int = 50) -> int:
    raw = request.query_params.get("limit")
    if raw and str(raw).isdigit():
        return min(int(raw), MAX_PAGE_SIZE)
    return default


def _parse_offset(request) -> int:
    raw = request.query_params.get("offset")
    return int(raw) if raw and str(raw).isdigit() else 0


class BaseTeacherView(APIView):
    """Resolve tenant context from URL kwargs or X-Institution-ID before authorization."""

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

        if not getattr(request, "tenant", None):
            raise DRFValidationError(
                {
                    "institution": "Tenant context is required. Provide X-Institution-ID header or URL parameter."
                }
            )

    def get_profile(self, request, id) -> TeacherProfile:
        tenant = request.tenant
        with tenant_context(tenant.id):
            profile = (
                TeacherProfile.all_objects.filter(institution=tenant, id=id)
                .select_related("membership", "membership__user")
                .first()
            )
            if not profile:
                raise generics.Http404("Teacher profile not found.")
            self.check_object_permissions(request, profile)
            return profile


class TeacherListCreateView(BaseTeacherView):
    """Staff directory (union view) and teacher creation."""

    method_permissions = {
        "GET": PermissionKey.TEACHER_RECORD_VIEW,
        "POST": PermissionKey.TEACHER_RECORD_MANAGE,
    }

    def get(self, request, *args, **kwargs):
        tenant = request.tenant
        with tenant_context(tenant.id):
            qs = (
                InstitutionMembership.all_objects.filter(institution=tenant, role__in=STAFF_ROLES)
                .select_related("user")
                .prefetch_related("teacher_profiles", "subject_assignments__subject")
            )

            role_param = request.query_params.get("role", "").upper()
            if role_param:
                qs = qs.filter(role=role_param)

            status_param = request.query_params.get("status", "").upper()
            if status_param:
                qs = qs.filter(status=status_param)

            designation_param = request.query_params.get("designation", "").strip()
            if designation_param:
                qs = qs.filter(teacher_profiles__designation__icontains=designation_param)

            subject_param = request.query_params.get("subject", "").strip()
            if subject_param:
                qs = qs.filter(
                    subject_assignments__subject_id=subject_param,
                    subject_assignments__is_active=True,
                )

            search_query = request.query_params.get("search", "").strip()
            if search_query:
                qs = qs.filter(
                    Q(user__name__icontains=search_query)
                    | Q(user__phone_number__icontains=search_query)
                    | Q(teacher_profiles__name_bn__icontains=search_query)
                    | Q(teacher_profiles__name_en__icontains=search_query)
                    | Q(teacher_profiles__employee_code__icontains=search_query)
                )

            qs = qs.distinct().order_by("user__name", "id")

            total_count = qs.count()
            limit = _parse_limit(request)
            offset = _parse_offset(request)
            page = qs[offset : offset + limit]

            return Response(
                {
                    "count": total_count,
                    "results": TeacherDirectorySerializer(page, many=True).data,
                },
                status=status.HTTP_200_OK,
            )

    def post(self, request, *args, **kwargs):
        tenant = request.tenant
        membership = get_active_membership(request.user, tenant)

        serializer = TeacherCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            with tenant_context(tenant.id):
                profile = TeacherService.create_teacher(
                    institution=tenant,
                    name_bn=data["name_bn"],
                    name_en=data["name_en"],
                    phone_number=data["phone_number"],
                    role=data.get("role", UserRole.TEACHER),
                    employee_code=data.get("employee_code", ""),
                    designation=data.get("designation", ""),
                    actor_user=request.user,
                    actor_membership=membership,
                    request_id=get_current_request_id(),
                    ip_address=request.META.get("REMOTE_ADDR"),
                )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(TeacherProfileSerializer(profile).data, status=status.HTTP_201_CREATED)


class TeacherDetailView(BaseTeacherView):
    """Retrieve or update a teacher profile."""

    method_permissions = {
        "GET": PermissionKey.TEACHER_RECORD_VIEW,
        "PUT": PermissionKey.TEACHER_RECORD_MANAGE,
        "PATCH": PermissionKey.TEACHER_RECORD_MANAGE,
    }

    def get(self, request, id, *args, **kwargs):
        profile = self.get_profile(request, id)
        return Response(TeacherProfileSerializer(profile).data, status=status.HTTP_200_OK)

    def patch(self, request, id, *args, **kwargs):
        rejected = IMMUTABLE_UPDATE_FIELDS.intersection(request.data.keys())
        if rejected:
            raise DRFValidationError(
                {
                    field: "This field cannot be changed through the teacher profile endpoint."
                    for field in sorted(rejected)
                }
            )

        profile = self.get_profile(request, id)
        membership = get_active_membership(request.user, request.tenant)

        serializer = TeacherUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        try:
            with tenant_context(request.tenant.id):
                updated = TeacherService.update_teacher(
                    profile,
                    actor_user=request.user,
                    actor_membership=membership,
                    request_id=get_current_request_id(),
                    ip_address=request.META.get("REMOTE_ADDR"),
                    **serializer.validated_data,
                )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(TeacherProfileSerializer(updated).data, status=status.HTTP_200_OK)

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)


class TeacherDeactivateView(BaseTeacherView):
    """Deactivate a teacher by transitioning the membership to INACTIVE."""

    required_permission = PermissionKey.TEACHER_RECORD_MANAGE

    def post(self, request, id, *args, **kwargs):
        profile = self.get_profile(request, id)
        membership = get_active_membership(request.user, request.tenant)

        with tenant_context(request.tenant.id):
            updated = TeacherService.set_membership_status(
                profile,
                active=False,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(TeacherProfileSerializer(updated).data, status=status.HTTP_200_OK)


class TeacherReactivateView(BaseTeacherView):
    """Reactivate a teacher by transitioning the membership back to ACTIVE."""

    required_permission = PermissionKey.TEACHER_RECORD_MANAGE

    def post(self, request, id, *args, **kwargs):
        profile = self.get_profile(request, id)
        membership = get_active_membership(request.user, request.tenant)

        with tenant_context(request.tenant.id):
            updated = TeacherService.set_membership_status(
                profile,
                active=True,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(TeacherProfileSerializer(updated).data, status=status.HTTP_200_OK)


class TeacherSubjectListCreateView(BaseTeacherView):
    """List or assign subject specialisations for a teacher."""

    method_permissions = {
        "GET": PermissionKey.TEACHER_RECORD_VIEW,
        "POST": PermissionKey.TEACHER_RECORD_MANAGE,
    }

    def get(self, request, id, *args, **kwargs):
        profile = self.get_profile(request, id)
        subjects = [assignment.subject for assignment in profile.subjects]
        return Response(
            {"count": len(subjects), "results": SubjectSerializer(subjects, many=True).data},
            status=status.HTTP_200_OK,
        )

    def post(self, request, id, *args, **kwargs):
        profile = self.get_profile(request, id)
        membership = get_active_membership(request.user, request.tenant)

        serializer = SubjectAssignmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            with tenant_context(request.tenant.id):
                assignment = TeacherService.assign_subject(
                    profile,
                    subject_id=str(serializer.validated_data["subject_id"]),
                    actor_user=request.user,
                    actor_membership=membership,
                    request_id=get_current_request_id(),
                    ip_address=request.META.get("REMOTE_ADDR"),
                )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(SubjectSerializer(assignment.subject).data, status=status.HTTP_201_CREATED)


class TeacherSubjectDetailView(BaseTeacherView):
    """Soft unassign a subject from a teacher."""

    required_permission = PermissionKey.TEACHER_RECORD_MANAGE

    def delete(self, request, id, subject_id, *args, **kwargs):
        profile = self.get_profile(request, id)
        membership = get_active_membership(request.user, request.tenant)

        try:
            with tenant_context(request.tenant.id):
                TeacherService.unassign_subject(
                    profile,
                    subject_id=str(subject_id),
                    actor_user=request.user,
                    actor_membership=membership,
                    request_id=get_current_request_id(),
                    ip_address=request.META.get("REMOTE_ADDR"),
                )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response({"message": "Subject unassigned successfully."}, status=status.HTTP_200_OK)


class TeacherImportPreviewView(BaseTeacherView):
    parser_classes = [MultiPartParser, FormParser]
    required_permission = PermissionKey.TEACHER_RECORD_MANAGE

    def post(self, request, *args, **kwargs):
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            raise DRFValidationError({"institution": "Active institution context is required."})
        membership = get_active_membership(request.user, tenant)
        uploaded = request.FILES.get("file")
        if uploaded is None:
            raise DRFValidationError({"file": "CSV file is required."})
        try:
            return Response(
                TeacherImportService.preview(
                    tenant,
                    uploaded,
                    actor_membership=membership,
                )
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc


class TeacherImportCommitView(BaseTeacherView):
    parser_classes = [MultiPartParser, FormParser]
    required_permission = PermissionKey.TEACHER_RECORD_MANAGE

    def post(self, request, *args, **kwargs):
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            raise DRFValidationError({"institution": "Active institution context is required."})
        membership = get_active_membership(request.user, tenant)
        uploaded = request.FILES.get("file")
        if uploaded is None:
            raise DRFValidationError({"file": "CSV file is required."})
        try:
            result = TeacherImportService.commit(
                institution=tenant,
                uploaded_file=uploaded,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(
            result,
            status=status.HTTP_201_CREATED if not result["errors"] else status.HTTP_400_BAD_REQUEST,
        )
