"""REST API views for Student Profiles and Enrollment Management (OCE-38 / M5.2).

Derived from:
- D07 API Specification Section 5
- D04 Roles and Permissions Section 5.1 & 6.5
- D05 Business Rules Section 4
"""

from __future__ import annotations

import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution
from apps.users.models import UserRole
from apps.users.permissions import get_active_membership

from .import_service import StudentImportService
from .models import StudentProfile
from .permissions import StudentPermission
from .serializers import (
    StudentArchiveSerializer,
    StudentContactPhoneSerializer,
    StudentCreateSerializer,
    StudentDetailSerializer,
    StudentProfileSerializer,
    StudentUpdateSerializer,
)
from .services import StudentService

logger = logging.getLogger("apps.students")


class BaseStudentView(APIView):
    """Base API view ensuring tenant resolution, context binding, and D04 authorization."""

    permission_classes = [IsAuthenticated, StudentPermission]

    def initial(self, request, *args, **kwargs):
        # 1. Resolve tenant context from URL kwargs or X-Institution-ID header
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


class StudentListCreateView(BaseStudentView):
    """List and create student profiles scoped strictly to an institution."""

    def get(self, request, *args, **kwargs):
        tenant = request.tenant
        membership = get_active_membership(request.user, tenant)
        if not membership:
            raise PermissionDenied("You do not have an active membership in this institution.")

        with tenant_context(tenant.id):
            qs = (
                StudentProfile.all_objects.filter(institution=tenant)
                .select_related("user", "membership")
                .prefetch_related(
                    "user__academic_enrollments__class_grade",
                    "user__academic_enrollments__academic_year",
                    "user__guardian_links__guardian",
                )
            )

            # Enforce Student self-only boundary (PERM-T001)
            if membership.role == UserRole.STUDENT:
                qs = qs.filter(user=request.user)

            # Filtering: Archive status
            include_archived = request.query_params.get("include_archived", "").lower() in (
                "true",
                "1",
            )
            is_archived_param = request.query_params.get("is_archived")
            if is_archived_param is not None:
                qs = qs.filter(is_archived=is_archived_param.lower() in ("true", "1"))
            elif not include_archived:
                qs = qs.filter(is_archived=False)

            # Filtering: Lifecycle Status
            status_param = request.query_params.get("status")
            if status_param:
                qs = qs.filter(status=status_param.upper())

            # Filtering: Class Grade
            class_grade_param = request.query_params.get("class_grade")
            if class_grade_param:
                from apps.academic.constants import EnrollmentStatus
                from apps.academic.models import Enrollment

                enrolled_user_ids = Enrollment.all_objects.filter(
                    institution=tenant,
                    class_grade_id=class_grade_param,
                    status=EnrollmentStatus.ACTIVE,
                ).values_list("student_id", flat=True)
                qs = qs.filter(user_id__in=enrolled_user_ids)

            # Filtering: Academic Year
            academic_year_param = request.query_params.get("academic_year")
            if academic_year_param:
                from apps.academic.constants import EnrollmentStatus
                from apps.academic.models import Enrollment

                enrolled_user_ids = Enrollment.all_objects.filter(
                    institution=tenant,
                    academic_year_id=academic_year_param,
                    status=EnrollmentStatus.ACTIVE,
                ).values_list("student_id", flat=True)
                qs = qs.filter(user_id__in=enrolled_user_ids)

            # Search query
            search_query = request.query_params.get("search", "").strip()
            if search_query:
                qs = qs.filter(
                    Q(student_id__icontains=search_query)
                    | Q(admission_number__icontains=search_query)
                    | Q(name_bn__icontains=search_query)
                    | Q(name_en__icontains=search_query)
                    | Q(user__name__icontains=search_query)
                    | Q(user__phone_number__icontains=search_query)
                )

            total_count = qs.count()

            # Pagination
            limit_param = request.query_params.get("limit")
            offset_param = request.query_params.get("offset")
            if limit_param and limit_param.isdigit():
                limit = min(int(limit_param), 100)
                offset = int(offset_param) if offset_param and offset_param.isdigit() else 0
                qs = qs[offset : offset + limit]
            elif offset_param and offset_param.isdigit():
                offset = int(offset_param)
                qs = qs[offset : offset + 50]

            serializer = StudentProfileSerializer(qs, many=True)
            return Response(
                {
                    "count": total_count,
                    "results": serializer.data,
                },
                status=status.HTTP_200_OK,
            )

    def post(self, request, *args, **kwargs):
        tenant = request.tenant
        membership = get_active_membership(request.user, tenant)
        if not membership:
            raise PermissionDenied("You do not have an active membership in this institution.")

        serializer = StudentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data

        request_id = get_current_request_id() or ""
        ip_addr = request.META.get("REMOTE_ADDR")

        try:
            with tenant_context(tenant.id):
                profile = StudentService.create_student(
                    institution=tenant,
                    student_id=vd["student_id"],
                    name_bn=vd.get("name_bn", ""),
                    name_en=vd.get("name_en", ""),
                    admission_number=vd.get("admission_number", ""),
                    phone_number=vd.get("phone_number", ""),
                    contact_phone=vd.get("contact_phone", ""),
                    date_of_birth=vd.get("date_of_birth"),
                    gender=vd.get("gender"),
                    blood_group=vd.get("blood_group"),
                    emergency_contact=vd.get("emergency_contact", ""),
                    address=vd.get("address", ""),
                    status=vd.get("status"),
                    class_grade_id=vd.get("class_grade_id") or vd.get("class_grade"),
                    academic_year_id=vd.get("academic_year_id") or vd.get("academic_year"),
                    roll_number=vd.get("roll_number", ""),
                    guardian_name=vd.get("guardian_name", ""),
                    guardian_phone=vd.get("guardian_phone", ""),
                    guardian_relationship=vd.get("guardian_relationship"),
                    actor_user=request.user,
                    actor_membership=membership,
                    request_id=request_id,
                    ip_address=ip_addr,
                )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(StudentDetailSerializer(profile).data, status=status.HTTP_201_CREATED)


class StudentDetailView(BaseStudentView):
    """Retrieve, update, or inspect a single student profile."""

    def _get_profile(self, request, identifier: str) -> StudentProfile:
        tenant = request.tenant
        with tenant_context(tenant.id):
            qs = (
                StudentProfile.all_objects.filter(institution=tenant)
                .select_related("user", "membership")
                .prefetch_related(
                    "user__academic_enrollments__class_grade",
                    "user__academic_enrollments__academic_year",
                    "user__guardian_links__guardian",
                )
            )
            # Try UUID lookup first, then student_id lookup
            try:
                profile = qs.filter(id=identifier).first()
            except (ValueError, DjangoValidationError):
                profile = None

            if not profile:
                profile = qs.filter(student_id=identifier).first()

            if not profile:
                raise generics.Http404("Student profile not found.")

            self.check_object_permissions(request, profile)
            return profile

    def get(self, request, id, *args, **kwargs):
        profile = self._get_profile(request, str(id))
        return Response(StudentDetailSerializer(profile).data, status=status.HTTP_200_OK)

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)

    def patch(self, request, id, *args, **kwargs):
        profile = self._get_profile(request, str(id))
        tenant = request.tenant
        membership = get_active_membership(request.user, tenant)

        serializer = StudentUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        request_id = get_current_request_id() or ""
        ip_addr = request.META.get("REMOTE_ADDR")

        try:
            with tenant_context(tenant.id):
                updated = StudentService.update_student(
                    profile,
                    actor_user=request.user,
                    actor_membership=membership,
                    request_id=request_id,
                    ip_address=ip_addr,
                    **serializer.validated_data,
                )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(StudentDetailSerializer(updated).data, status=status.HTTP_200_OK)


class StudentArchiveView(BaseStudentView):
    """Archive a student profile while strictly preserving historical academic records."""

    def post(self, request, id, *args, **kwargs):
        tenant = request.tenant
        membership = get_active_membership(request.user, tenant)
        if not membership or membership.role not in (
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
            UserRole.AUTHORIZED_STAFF,
        ):
            raise PermissionDenied(
                "Only administrative leadership and staff can archive student profiles."
            )

        # Find profile
        with tenant_context(tenant.id):
            qs = StudentProfile.all_objects.filter(institution=tenant)
            try:
                profile = qs.filter(id=id).first()
            except (ValueError, DjangoValidationError):
                profile = None

            if not profile:
                profile = qs.filter(student_id=str(id)).first()

            if not profile:
                raise generics.Http404("Student profile not found.")

            serializer = StudentArchiveSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            reason = serializer.validated_data.get("reason", "")

            request_id = get_current_request_id() or ""
            ip_addr = request.META.get("REMOTE_ADDR")

            archived = StudentService.archive_student(
                profile,
                reason=reason,
                actor_user=request.user,
                actor_membership=membership,
                request_id=request_id,
                ip_address=ip_addr,
            )

            return Response(
                {
                    "message": "Student profile archived successfully.",
                    "student": StudentDetailSerializer(archived).data,
                },
                status=status.HTTP_200_OK,
            )


class StudentImportPreviewView(BaseStudentView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, *args, **kwargs):
        tenant = request.tenant
        uploaded = request.FILES.get("file")
        if uploaded is None:
            raise DRFValidationError({"file": "CSV file is required."})
        try:
            return Response(StudentImportService.preview(tenant, uploaded))
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc


class StudentImportCommitView(BaseStudentView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, *args, **kwargs):
        tenant = request.tenant
        membership = get_active_membership(request.user, tenant)
        uploaded = request.FILES.get("file")
        if uploaded is None:
            raise DRFValidationError({"file": "CSV file is required."})
        try:
            result = StudentImportService.commit(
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


class StudentSelfContactPhoneView(BaseStudentView):
    """Allow an authenticated student to update only their own optional contact phone."""

    permission_classes = [IsAuthenticated]

    def _get_self_profile(self, request):
        membership = get_active_membership(request.user, request.tenant)
        if not membership or membership.role != UserRole.STUDENT:
            raise PermissionDenied("Only an authenticated student may use this endpoint.")
        with tenant_context(request.tenant.id):
            profile = StudentProfile.all_objects.filter(
                institution=request.tenant, user=request.user
            ).first()
        if not profile:
            raise generics.Http404("Student profile not found.")
        return profile, membership

    def get(self, request, *args, **kwargs):
        profile, _membership = self._get_self_profile(request)
        return Response(
            {"contact_phone": profile.contact_phone},
            status=status.HTTP_200_OK,
        )

    def patch(self, request, *args, **kwargs):
        profile, membership = self._get_self_profile(request)
        serializer = StudentContactPhoneSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if "contact_phone" not in serializer.validated_data:
            return Response({"contact_phone": profile.contact_phone}, status=status.HTTP_200_OK)
        with tenant_context(request.tenant.id):
            updated = StudentService.update_student(
                profile,
                contact_phone=serializer.validated_data["contact_phone"],
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(
            {"contact_phone": updated.contact_phone},
            status=status.HTTP_200_OK,
        )
