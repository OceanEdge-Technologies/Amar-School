"""API views for Academic Structure, Years, Classes/Batches, Holidays, and Enrollments (OCE-37)."""

from __future__ import annotations

import datetime

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution
from apps.users.models import UserRole
from apps.users.permissions import (
    HasInstitutionPermission,
    PermissionKey,
    get_active_membership,
)

from .constants import (
    HolidayType,
)
from .models import (
    AcademicClass,
    AcademicYear,
    ClassSubject,
    Enrollment,
    Holiday,
    Subject,
)
from .serializers import (
    AcademicClassSerializer,
    AcademicYearSerializer,
    BulkPromotionSerializer,
    ClassSubjectSerializer,
    ClassSubjectTeacherSerializer,
    ClassSubjectTeacherWriteSerializer,
    ClassSubjectUpdateSerializer,
    ClassSubjectWriteSerializer,
    EnrollmentSerializer,
    HolidaySerializer,
    PromotionSerializer,
    SubjectSerializer,
    SubjectWriteSerializer,
)
from .services import (
    AcademicClassService,
    AcademicYearService,
    ClassSubjectService,
    EnrollmentService,
    HolidayService,
    SubjectService,
)

MAX_PAGE_SIZE = 100


def _parse_limit(request, default: int = 50) -> int:
    raw = request.query_params.get("limit")
    if raw and str(raw).isdigit():
        return min(int(raw), MAX_PAGE_SIZE)
    return default


def _parse_offset(request) -> int:
    raw = request.query_params.get("offset")
    return int(raw) if raw and str(raw).isdigit() else 0


class BaseAcademicView(APIView):
    """Base API view providing tenant context resolution and isolation for academic endpoints."""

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


# =============================================================================
# Academic Year Views
# =============================================================================


class AcademicYearListCreateView(BaseAcademicView):
    """List or create academic years for an institution."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.ACADEMIC_YEAR_VIEW,
        "POST": PermissionKey.ACADEMIC_YEAR_MANAGE,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            qs = AcademicYear.objects.filter(institution=tenant)
            is_active = request.query_params.get("is_active")
            if is_active is not None:
                qs = qs.filter(is_active=is_active.lower() in ("true", "1"))
            status_param = request.query_params.get("status")
            if status_param:
                qs = qs.filter(status=status_param.upper())
            serializer = AcademicYearSerializer(qs, many=True)
            return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        serializer = AcademicYearSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            ay = AcademicYearService.create_academic_year(
                institution=tenant,
                name=serializer.validated_data["name"],
                start_date=serializer.validated_data["start_date"],
                end_date=serializer.validated_data["end_date"],
                code=serializer.validated_data.get("code", ""),
                is_active=serializer.validated_data.get("is_active", False),
                description=serializer.validated_data.get("description", ""),
                settings=serializer.validated_data.get("settings", {}),
                actor_user=request.user,
            )
            return Response(AcademicYearSerializer(ay).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )


class AcademicYearDetailView(BaseAcademicView):
    """Retrieve or update an academic year."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.ACADEMIC_YEAR_VIEW,
        "PUT": PermissionKey.ACADEMIC_YEAR_MANAGE,
        "PATCH": PermissionKey.ACADEMIC_YEAR_MANAGE,
    }

    def _get_academic_year(self, request, id) -> AcademicYear:
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            ay = get_object_or_404(AcademicYear, id=id, institution=tenant)
            self.check_object_permissions(request, ay)
            return ay

    def get(self, request, id, *args, **kwargs):
        ay = self._get_academic_year(request, id)
        return Response(AcademicYearSerializer(ay).data, status=status.HTTP_200_OK)

    def patch(self, request, id, *args, **kwargs):
        ay = self._get_academic_year(request, id)
        serializer = AcademicYearSerializer(ay, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)


class AcademicYearActivateView(BaseAcademicView):
    """Atomically activate an academic year."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.ACADEMIC_YEAR_MANAGE

    def post(self, request, id, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            ay = get_object_or_404(AcademicYear, id=id, institution=tenant)
            self.check_object_permissions(request, ay)
            activated = AcademicYearService.activate_academic_year(ay, actor_user=request.user)
            return Response(AcademicYearSerializer(activated).data, status=status.HTTP_200_OK)


class AcademicYearArchiveView(BaseAcademicView):
    """Safely archive an academic year."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.ACADEMIC_YEAR_MANAGE

    def post(self, request, id, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            ay = get_object_or_404(AcademicYear, id=id, institution=tenant)
            self.check_object_permissions(request, ay)
            archived = AcademicYearService.archive_academic_year(ay, actor_user=request.user)
            return Response(AcademicYearSerializer(archived).data, status=status.HTTP_200_OK)


# =============================================================================
# Academic Class / Coaching Batch Views
# =============================================================================


class AcademicClassListCreateView(BaseAcademicView):
    """List or create School classes or Coaching Center batches."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.CLASS_VIEW,
        "POST": PermissionKey.CLASS_MANAGE,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            qs = AcademicClass.objects.filter(institution=tenant)
            is_active = request.query_params.get("is_active")
            if is_active is not None:
                qs = qs.filter(is_active=is_active.lower() in ("true", "1"))
            class_type = request.query_params.get("class_type")
            if class_type:
                qs = qs.filter(class_type=class_type.upper())
            ay_id = request.query_params.get("academic_year_id")
            if ay_id:
                qs = qs.filter(academic_year_id=ay_id)
            serializer = AcademicClassSerializer(qs, many=True)
            return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        serializer = AcademicClassSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        academic_year = serializer.validated_data.get("academic_year")
        if academic_year and academic_year.institution_id != tenant.id:
            return Response(
                {"academic_year": "Academic year belongs to a different institution."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            cls = AcademicClassService.create_class(
                institution=tenant,
                name=serializer.validated_data["name"],
                code=serializer.validated_data.get("code", ""),
                class_type=serializer.validated_data.get("class_type"),
                academic_year=academic_year,
                sort_order=serializer.validated_data.get("sort_order", 0),
                is_active=serializer.validated_data.get("is_active", True),
                capacity=serializer.validated_data.get("capacity"),
                description=serializer.validated_data.get("description", ""),
                actor_user=request.user,
            )
            return Response(AcademicClassSerializer(cls).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )


class AcademicClassDetailView(BaseAcademicView):
    """Retrieve or update a class or batch."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.CLASS_VIEW,
        "PUT": PermissionKey.CLASS_MANAGE,
        "PATCH": PermissionKey.CLASS_MANAGE,
    }

    def _get_class(self, request, id) -> AcademicClass:
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            cls = get_object_or_404(AcademicClass, id=id, institution=tenant)
            self.check_object_permissions(request, cls)
            return cls

    def get(self, request, id, *args, **kwargs):
        cls = self._get_class(request, id)
        return Response(AcademicClassSerializer(cls).data, status=status.HTTP_200_OK)

    def patch(self, request, id, *args, **kwargs):
        cls = self._get_class(request, id)
        serializer = AcademicClassSerializer(cls, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)


class AcademicClassArchiveView(BaseAcademicView):
    """Safely archive a class/batch without altering historical enrollments."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.CLASS_MANAGE

    def post(self, request, id, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            cls = get_object_or_404(AcademicClass, id=id, institution=tenant)
            self.check_object_permissions(request, cls)
            archived = AcademicClassService.archive_class(cls, actor_user=request.user)
            return Response(AcademicClassSerializer(archived).data, status=status.HTTP_200_OK)


# =============================================================================
# Holiday Calendar Views
# =============================================================================


class HolidayListCreateView(BaseAcademicView):
    """List or create institution-specific holidays."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.HOLIDAY_VIEW,
        "POST": PermissionKey.HOLIDAY_MANAGE,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            qs = Holiday.objects.filter(institution=tenant)
            ay_id = request.query_params.get("academic_year_id")
            if ay_id:
                qs = qs.filter(academic_year_id=ay_id)
            holiday_type = request.query_params.get("holiday_type")
            if holiday_type:
                qs = qs.filter(holiday_type=holiday_type.upper())
            from_date = request.query_params.get("from_date")
            if from_date:
                qs = qs.filter(end_date__gte=from_date)
            to_date = request.query_params.get("to_date")
            if to_date:
                qs = qs.filter(start_date__lte=to_date)
            serializer = HolidaySerializer(qs, many=True)
            return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        serializer = HolidaySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        academic_year = serializer.validated_data.get("academic_year")
        if academic_year and academic_year.institution_id != tenant.id:
            return Response(
                {"academic_year": "Academic year belongs to a different institution."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            holiday = HolidayService.create_holiday(
                institution=tenant,
                name=serializer.validated_data["name"],
                start_date=serializer.validated_data["start_date"],
                end_date=serializer.validated_data["end_date"],
                holiday_type=serializer.validated_data.get(
                    "holiday_type", HolidayType.INSTITUTIONAL
                ),
                academic_year=academic_year,
                description=serializer.validated_data.get("description", ""),
                actor_user=request.user,
            )
            return Response(HolidaySerializer(holiday).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )


class HolidayDetailView(BaseAcademicView):
    """Retrieve, update, or delete a holiday record."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.HOLIDAY_VIEW,
        "PUT": PermissionKey.HOLIDAY_MANAGE,
        "PATCH": PermissionKey.HOLIDAY_MANAGE,
        "DELETE": PermissionKey.HOLIDAY_MANAGE,
    }

    def _get_holiday(self, request, id) -> Holiday:
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            holiday = get_object_or_404(Holiday, id=id, institution=tenant)
            self.check_object_permissions(request, holiday)
            return holiday

    def get(self, request, id, *args, **kwargs):
        holiday = self._get_holiday(request, id)
        return Response(HolidaySerializer(holiday).data, status=status.HTTP_200_OK)

    def patch(self, request, id, *args, **kwargs):
        holiday = self._get_holiday(request, id)
        serializer = HolidaySerializer(holiday, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)

    def delete(self, request, id, *args, **kwargs):
        holiday = self._get_holiday(request, id)
        holiday.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# =============================================================================
# Student Enrollment Views
# =============================================================================


class EnrollmentListCreateView(BaseAcademicView):
    """List or create student enrollment records."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.ENROLLMENT_VIEW,
        "POST": PermissionKey.ENROLLMENT_MANAGE,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            qs = Enrollment.objects.filter(institution=tenant).select_related(
                "student", "academic_year", "class_grade", "previous_enrollment__class_grade"
            )

            # Student role may only view their own enrollment records (D04, PERM-T001)
            membership = get_active_membership(request.user, tenant)
            if membership and membership.role == UserRole.STUDENT:
                qs = qs.filter(student=request.user)
            else:
                student_id = request.query_params.get("student_id")
                if student_id:
                    qs = qs.filter(student_id=student_id)

            ay_id = request.query_params.get("academic_year_id")
            if ay_id:
                qs = qs.filter(academic_year_id=ay_id)
            class_id = request.query_params.get("class_id")
            if class_id:
                qs = qs.filter(class_grade_id=class_id)
            enr_status = request.query_params.get("status")
            if enr_status:
                qs = qs.filter(status=enr_status.upper())

            serializer = EnrollmentSerializer(qs, many=True)
            return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        serializer = EnrollmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        student = serializer.validated_data["student"]
        academic_year = serializer.validated_data["academic_year"]
        class_grade = serializer.validated_data["class_grade"]
        roll_number = serializer.validated_data.get("roll_number", "")
        start_date = serializer.validated_data.get("start_date")
        remarks = serializer.validated_data.get("remarks", "")

        try:
            enrollment = EnrollmentService.enroll_student(
                institution=tenant,
                student=student,
                academic_year=academic_year,
                class_grade=class_grade,
                roll_number=roll_number,
                start_date=start_date,
                remarks=remarks,
                actor_user=request.user,
            )
            return Response(EnrollmentSerializer(enrollment).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )


class EnrollmentDetailView(BaseAcademicView):
    """Retrieve or update a student enrollment record."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.ENROLLMENT_VIEW,
        "PUT": PermissionKey.ENROLLMENT_MANAGE,
        "PATCH": PermissionKey.ENROLLMENT_MANAGE,
    }

    def _get_enrollment(self, request, id) -> Enrollment:
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            enr = get_object_or_404(
                Enrollment.objects.select_related(
                    "student", "academic_year", "class_grade", "previous_enrollment__class_grade"
                ),
                id=id,
                institution=tenant,
            )
            self.check_object_permissions(request, enr)
            return enr

    def get(self, request, id, *args, **kwargs):
        enr = self._get_enrollment(request, id)
        return Response(EnrollmentSerializer(enr).data, status=status.HTTP_200_OK)

    def patch(self, request, id, *args, **kwargs):
        enr = self._get_enrollment(request, id)
        serializer = EnrollmentSerializer(enr, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            return Response(
                {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)


class EnrollmentPromoteView(BaseAcademicView):
    """Promote an individual student to the next class and academic year (DEC-05)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.ENROLLMENT_PROMOTE

    def post(self, request, id, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            enr = get_object_or_404(
                Enrollment.objects.select_related("student", "academic_year", "class_grade"),
                id=id,
                institution=tenant,
            )
            self.check_object_permissions(request, enr)

            serializer = PromotionSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)

            target_ay = get_object_or_404(
                AcademicYear,
                id=serializer.validated_data["target_academic_year_id"],
                institution=tenant,
            )
            target_class = get_object_or_404(
                AcademicClass, id=serializer.validated_data["target_class_id"], institution=tenant
            )

            try:
                new_enr = EnrollmentService.promote_student(
                    enr,
                    target_academic_year=target_ay,
                    target_class_grade=target_class,
                    new_roll_number=serializer.validated_data.get("new_roll_number"),
                    effective_date=serializer.validated_data.get("effective_date"),
                    remarks=serializer.validated_data.get("remarks", ""),
                    actor_user=request.user,
                )
                return Response(EnrollmentSerializer(new_enr).data, status=status.HTTP_201_CREATED)
            except DjangoValidationError as exc:
                return Response(
                    {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                    status=status.HTTP_400_BAD_REQUEST,
                )


class EnrollmentBulkPromoteView(BaseAcademicView):
    """Bulk promote active students from one class/year to a target class/year."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.ENROLLMENT_PROMOTE

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        serializer = BulkPromotionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with tenant_context(tenant.id):
            source_class = get_object_or_404(
                AcademicClass, id=serializer.validated_data["source_class_id"], institution=tenant
            )
            source_ay = get_object_or_404(
                AcademicYear,
                id=serializer.validated_data["source_academic_year_id"],
                institution=tenant,
            )
            target_class = get_object_or_404(
                AcademicClass, id=serializer.validated_data["target_class_id"], institution=tenant
            )
            target_ay = get_object_or_404(
                AcademicYear,
                id=serializer.validated_data["target_academic_year_id"],
                institution=tenant,
            )

            try:
                promoted = EnrollmentService.bulk_promote_class(
                    institution=tenant,
                    source_class=source_class,
                    source_academic_year=source_ay,
                    target_class=target_class,
                    target_academic_year=target_ay,
                    student_ids=serializer.validated_data.get("student_ids"),
                    effective_date=serializer.validated_data.get("effective_date"),
                    actor_user=request.user,
                )
                return Response(
                    {
                        "promoted_count": len(promoted),
                        "enrollments": EnrollmentSerializer(promoted, many=True).data,
                    },
                    status=status.HTTP_201_CREATED,
                )
            except DjangoValidationError as exc:
                return Response(
                    {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                    status=status.HTTP_400_BAD_REQUEST,
                )


class EnrollmentWithdrawView(BaseAcademicView):
    """Mark student enrollment as WITHDRAWN."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.ENROLLMENT_MANAGE

    def post(self, request, id, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            enr = get_object_or_404(
                Enrollment.objects.select_related("student", "academic_year", "class_grade"),
                id=id,
                institution=tenant,
            )
            self.check_object_permissions(request, enr)

            effective_date = request.data.get("effective_date")
            eff_dt = datetime.date.fromisoformat(effective_date) if effective_date else None
            remarks = request.data.get("remarks", "")

            try:
                withdrawn = EnrollmentService.withdraw_student(
                    enr,
                    effective_date=eff_dt,
                    remarks=remarks,
                    actor_user=request.user,
                )
                return Response(EnrollmentSerializer(withdrawn).data, status=status.HTTP_200_OK)
            except DjangoValidationError as exc:
                return Response(
                    {"error": exc.message_dict if hasattr(exc, "message_dict") else exc.messages},
                    status=status.HTTP_400_BAD_REQUEST,
                )


# =============================================================================
# Subject Views (OCE-39 / D53, D54)
# =============================================================================


class BaseSubjectView(BaseAcademicView):
    """Shared tenant resolution for subject endpoints."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]

    def get_subject(self, request, id) -> Subject:
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            subject = get_object_or_404(Subject, id=id, institution=tenant)
            self.check_object_permissions(request, subject)
            return subject


class SubjectListCreateView(BaseSubjectView):
    """List or create institution-scoped subjects."""

    method_permissions = {
        "GET": PermissionKey.SUBJECT_VIEW,
        "POST": PermissionKey.SUBJECT_MANAGE,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            qs = Subject.objects.filter(institution=tenant).order_by("name")

            search_query = request.query_params.get("search", "").strip()
            if search_query:
                qs = qs.filter(Q(name__icontains=search_query) | Q(code__icontains=search_query))

            is_active_param = request.query_params.get("is_active")
            if is_active_param is not None:
                qs = qs.filter(is_active=is_active_param.lower() in ("true", "1"))

            total_count = qs.count()
            limit = _parse_limit(request, default=100)
            offset = _parse_offset(request)
            qs = qs[offset : offset + limit]

            return Response(
                {"count": total_count, "results": SubjectSerializer(qs, many=True).data},
                status=status.HTTP_200_OK,
            )

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)
        serializer = SubjectWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        subject = SubjectService.create_subject(
            institution=tenant,
            name=serializer.validated_data["name"],
            code=serializer.validated_data.get("code", ""),
            is_active=serializer.validated_data.get("is_active", True),
            actor_user=request.user,
            actor_membership=membership,
            request_id=get_current_request_id(),
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        return Response(SubjectSerializer(subject).data, status=status.HTTP_201_CREATED)


class SubjectDetailView(BaseSubjectView):
    """Retrieve or update a single subject."""

    method_permissions = {
        "GET": PermissionKey.SUBJECT_VIEW,
        "PUT": PermissionKey.SUBJECT_MANAGE,
        "PATCH": PermissionKey.SUBJECT_MANAGE,
    }

    def get(self, request, id, *args, **kwargs):
        subject = self.get_subject(request, id)
        return Response(SubjectSerializer(subject).data, status=status.HTTP_200_OK)

    def patch(self, request, id, *args, **kwargs):
        subject = self.get_subject(request, id)
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)

        serializer = SubjectWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        with tenant_context(tenant.id):
            updated = SubjectService.update_subject(
                subject,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
                **serializer.validated_data,
            )
        return Response(SubjectSerializer(updated).data, status=status.HTTP_200_OK)

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)


class SubjectDeactivateView(BaseSubjectView):
    """Soft deactivate a subject."""

    required_permission = PermissionKey.SUBJECT_MANAGE

    def post(self, request, id, *args, **kwargs):
        subject = self.get_subject(request, id)
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)

        with tenant_context(tenant.id):
            deactivated = SubjectService.deactivate_subject(
                subject,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(SubjectSerializer(deactivated).data, status=status.HTTP_200_OK)


# =============================================================================
# Class-Subject Curriculum (D78 / OCE-148)
# =============================================================================


class BaseClassSubjectView(BaseSubjectView):
    """Shared tenant resolution and lookup for class-subject endpoints."""

    def get_class_subject(self, request, id) -> ClassSubject:
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            class_subject = get_object_or_404(
                ClassSubject.objects.select_related("academic_class", "subject").prefetch_related(
                    "teachers__teacher_membership__user"
                ),
                id=id,
                institution=tenant,
            )
            self.check_object_permissions(request, class_subject)
            return class_subject

    def serialize(self, class_subject: ClassSubject) -> dict:
        refreshed = (
            ClassSubject.objects.select_related("academic_class", "subject")
            .prefetch_related("teachers__teacher_membership__user")
            .get(pk=class_subject.pk)
        )
        return ClassSubjectSerializer(refreshed).data


class ClassSubjectListCreateView(BaseClassSubjectView):
    """List curriculum links or link a subject to a class."""

    method_permissions = {
        "GET": PermissionKey.SUBJECT_VIEW,
        "POST": PermissionKey.SUBJECT_MANAGE,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        with tenant_context(tenant.id):
            qs = (
                ClassSubject.objects.filter(institution=tenant)
                .select_related("academic_class", "subject")
                .prefetch_related("teachers__teacher_membership__user")
            )
            class_id = request.query_params.get("class_id")
            if class_id:
                qs = qs.filter(academic_class_id=class_id)
            subject_id = request.query_params.get("subject_id")
            if subject_id:
                qs = qs.filter(subject_id=subject_id)
            is_active_param = request.query_params.get("is_active")
            if is_active_param is not None:
                qs = qs.filter(is_active=is_active_param.lower() in ("true", "1"))
            search_query = request.query_params.get("search", "").strip()
            if search_query:
                qs = qs.filter(
                    Q(subject__name__icontains=search_query)
                    | Q(subject__code__icontains=search_query)
                    | Q(academic_class__name__icontains=search_query)
                )

            total_count = qs.count()
            limit = _parse_limit(request, default=100)
            offset = _parse_offset(request)
            qs = qs[offset : offset + limit]
            return Response(
                {"count": total_count, "results": ClassSubjectSerializer(qs, many=True).data},
                status=status.HTTP_200_OK,
            )

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)
        serializer = ClassSubjectWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with tenant_context(tenant.id):
            class_subject = ClassSubjectService.create_class_subject(
                tenant,
                class_id=data["class_id"],
                subject_id=data.get("subject_id"),
                name=data.get("name", ""),
                code=data.get("code", ""),
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(self.serialize(class_subject), status=status.HTTP_201_CREATED)


class ClassSubjectDetailView(BaseClassSubjectView):
    """Retrieve or update a class curriculum link."""

    method_permissions = {
        "GET": PermissionKey.SUBJECT_VIEW,
        "PUT": PermissionKey.SUBJECT_MANAGE,
        "PATCH": PermissionKey.SUBJECT_MANAGE,
    }

    def get(self, request, id, *args, **kwargs):
        return Response(self.serialize(self.get_class_subject(request, id)))

    def patch(self, request, id, *args, **kwargs):
        class_subject = self.get_class_subject(request, id)
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)
        serializer = ClassSubjectUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with tenant_context(tenant.id):
            if "is_active" in serializer.validated_data:
                class_subject = ClassSubjectService.set_active(
                    class_subject,
                    is_active=serializer.validated_data["is_active"],
                    actor_user=request.user,
                    actor_membership=membership,
                    request_id=get_current_request_id(),
                    ip_address=request.META.get("REMOTE_ADDR"),
                )
        return Response(self.serialize(class_subject))

    def put(self, request, id, *args, **kwargs):
        return self.patch(request, id, *args, **kwargs)


class ClassSubjectDeactivateView(BaseClassSubjectView):
    """Soft deactivate a class-subject, blocking while timetable rows exist."""

    required_permission = PermissionKey.SUBJECT_MANAGE

    def post(self, request, id, *args, **kwargs):
        class_subject = self.get_class_subject(request, id)
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)
        with tenant_context(tenant.id):
            class_subject = ClassSubjectService.set_active(
                class_subject,
                is_active=False,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(self.serialize(class_subject), status=status.HTTP_200_OK)


class ClassSubjectTimetableEntriesView(BaseClassSubjectView):
    """List timetable rows that depend on this class-subject."""

    required_permission = PermissionKey.SUBJECT_VIEW

    def get(self, request, id, *args, **kwargs):
        class_subject = self.get_class_subject(request, id)
        teacher_id = request.query_params.get("teacher_membership_id")
        parsed_teacher_id = int(teacher_id) if teacher_id and teacher_id.isdigit() else None
        entries = ClassSubjectService._timetable_entries(class_subject, parsed_teacher_id)
        return Response({"count": len(entries), "results": entries})


class ClassSubjectTeacherListCreateView(BaseClassSubjectView):
    """List or assign teachers eligible for a class-subject."""

    method_permissions = {
        "GET": PermissionKey.SUBJECT_VIEW,
        "POST": PermissionKey.SUBJECT_MANAGE,
    }

    def get(self, request, id, *args, **kwargs):
        class_subject = self.get_class_subject(request, id)
        assignments = class_subject.teachers.select_related("teacher_membership__user")
        return Response(
            {
                "count": assignments.count(),
                "results": ClassSubjectTeacherSerializer(assignments, many=True).data,
            }
        )

    def post(self, request, id, *args, **kwargs):
        class_subject = self.get_class_subject(request, id)
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)
        serializer = ClassSubjectTeacherWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with tenant_context(tenant.id):
            assignment = ClassSubjectService.assign_teacher(
                class_subject,
                teacher_membership_id=serializer.validated_data["teacher_membership_id"],
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(
            ClassSubjectTeacherSerializer(assignment).data, status=status.HTTP_201_CREATED
        )


class ClassSubjectTeacherDetailView(BaseClassSubjectView):
    """Remove a teacher's eligibility for a class-subject."""

    required_permission = PermissionKey.SUBJECT_MANAGE

    def delete(self, request, id, membership_id, *args, **kwargs):
        class_subject = self.get_class_subject(request, id)
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)
        with tenant_context(tenant.id):
            assignment = ClassSubjectService.unassign_teacher(
                class_subject,
                teacher_membership_id=int(membership_id),
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id(),
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return Response(ClassSubjectTeacherSerializer(assignment).data, status=status.HTTP_200_OK)
