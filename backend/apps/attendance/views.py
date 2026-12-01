"""REST API views for attendance management (OCE-40 / M5.4)."""

from __future__ import annotations

import datetime

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.models import Institution
from apps.students.models import StudentProfile
from apps.users.models import UserRole
from apps.users.permissions import HasInstitutionPermission, PermissionKey, get_active_membership

from .models import AttendancePeriod, AttendanceRecord
from .serializers import (
    AttendanceCorrectionSerializer,
    AttendancePeriodCreateSerializer,
    AttendancePeriodSerializer,
    AttendancePeriodUpdateSerializer,
    AttendanceRecordDetailSerializer,
    AttendanceRecordSerializer,
    BulkAttendanceSerializer,
)
from .services import AttendanceService

MAX_PAGE_SIZE = 100


def _parse_limit(request, default: int = 50) -> int:
    raw = request.query_params.get("limit")
    return min(int(raw), MAX_PAGE_SIZE) if raw and raw.isdigit() else default


def _parse_offset(request) -> int:
    raw = request.query_params.get("offset")
    return int(raw) if raw and raw.isdigit() else 0


def _parse_date(value: str | None):
    if not value:
        return None
    try:
        return datetime.date.fromisoformat(value)
    except ValueError as exc:
        raise DRFValidationError({"date": "Use ISO date format YYYY-MM-DD."}) from exc


class BaseAttendanceView(APIView):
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


class AttendancePeriodListCreateView(BaseAttendanceView):
    method_permissions = {
        "GET": PermissionKey.ATTENDANCE_VIEW,
        "POST": PermissionKey.ATTENDANCE_RECORD,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        queryset = AttendanceService.periods_queryset(tenant)
        is_active = request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1"))
        return Response(AttendancePeriodSerializer(queryset, many=True).data)

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        serializer = AttendancePeriodCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            period = AttendanceService.create_period(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
                **serializer.validated_data,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(AttendancePeriodSerializer(period).data, status=status.HTTP_201_CREATED)


class AttendancePeriodDetailView(BaseAttendanceView):
    method_permissions = {
        "GET": PermissionKey.ATTENDANCE_VIEW,
        "PATCH": PermissionKey.ATTENDANCE_RECORD,
        "DELETE": PermissionKey.ATTENDANCE_RECORD,
    }

    def _get_period(self, request, period_id) -> AttendancePeriod:
        period = AttendancePeriod.all_objects.filter(
            institution=self.get_tenant(request), id=period_id
        ).first()
        if period is None:
            raise NotFound("Attendance period not found.")
        return period

    def get(self, request, id, *args, **kwargs):
        return Response(AttendancePeriodSerializer(self._get_period(request, id)).data)

    def patch(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        period = self._get_period(request, id)
        serializer = AttendancePeriodUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            period = AttendanceService.update_period(
                period,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
                **serializer.validated_data,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(AttendancePeriodSerializer(period).data)

    def delete(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        period = self._get_period(request, id)
        try:
            AttendanceService.delete_period(
                period,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class AttendanceRecordListView(BaseAttendanceView):
    required_permission = PermissionKey.ATTENDANCE_VIEW

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = AttendanceService.scoped_queryset(tenant, request.user, membership)

        attendance_date = _parse_date(request.query_params.get("date"))
        if attendance_date:
            queryset = queryset.filter(attendance_date=attendance_date)
        date_from = _parse_date(request.query_params.get("from"))
        if date_from:
            queryset = queryset.filter(attendance_date__gte=date_from)
        date_to = _parse_date(request.query_params.get("to"))
        if date_to:
            queryset = queryset.filter(attendance_date__lte=date_to)
        class_id = request.query_params.get("class_id") or request.query_params.get("class_grade")
        if class_id:
            queryset = queryset.filter(enrollment__class_grade_id=class_id)
        period_id = request.query_params.get("period_id")
        if period_id:
            queryset = queryset.filter(period_id=period_id)
        status_value = request.query_params.get("status")
        if status_value:
            queryset = queryset.filter(status=status_value.upper())
        student_user_id = request.query_params.get("student_id")
        if student_user_id and membership.role != UserRole.STUDENT:
            queryset = queryset.filter(enrollment__student_id=student_user_id)

        total = queryset.count()
        limit = _parse_limit(request)
        offset = _parse_offset(request)
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": AttendanceRecordSerializer(page, many=True).data}
        )


class BulkAttendanceView(BaseAttendanceView):
    required_permission = PermissionKey.ATTENDANCE_RECORD

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        serializer = BulkAttendanceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            counts = AttendanceService.bulk_record(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                attendance_date=data["attendance_date"],
                class_id=data["class_id"],
                period_id=data["period_id"],
                records=[dict(row) for row in data["records"]],
                correction_reason=data.get("correction_reason", ""),
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(counts, status=status.HTTP_200_OK)


class AttendanceRecordDetailView(BaseAttendanceView):
    method_permissions = {
        "GET": PermissionKey.ATTENDANCE_VIEW,
        "PATCH": PermissionKey.ATTENDANCE_RECORD,
    }

    def _get_record(self, request, record_id) -> AttendanceRecord:
        membership = self.get_membership(request)
        queryset = AttendanceRecord.all_objects.filter(
            institution=self.get_tenant(request), id=record_id
        ).select_related(
            "enrollment__student",
            "enrollment__class_grade",
            "period",
        )
        if membership.role == UserRole.STUDENT:
            queryset = queryset.filter(enrollment__student=request.user)
        record = queryset.first()
        if record is None:
            raise NotFound("Attendance record not found.")
        return record

    def get(self, request, id, *args, **kwargs):
        record = self._get_record(request, id)
        return Response(AttendanceRecordDetailSerializer(record).data)

    def patch(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        record = self._get_record(request, id)
        serializer = AttendanceCorrectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            record = AttendanceService.correct_record(
                record,
                actor_user=request.user,
                actor_membership=membership,
                status_value=serializer.validated_data["status"],
                correction_reason=serializer.validated_data.get("correction_reason", ""),
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(AttendanceRecordDetailSerializer(record).data)


class AttendanceSummaryView(BaseAttendanceView):
    required_permission = PermissionKey.ATTENDANCE_VIEW

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        date_from = _parse_date(request.query_params.get("from"))
        date_to = _parse_date(request.query_params.get("to"))
        class_id = request.query_params.get("class_id") or request.query_params.get("class_grade")
        student_user = request.user if membership.role == UserRole.STUDENT else None
        return Response(
            AttendanceService.summary(
                tenant,
                class_id=class_id,
                date_from=date_from,
                date_to=date_to,
                student_user=student_user,
            )
        )


class StudentAttendanceSummaryView(BaseAttendanceView):
    required_permission = PermissionKey.ATTENDANCE_VIEW

    def get(self, request, student_id, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        student = StudentProfile.all_objects.filter(institution=tenant, id=student_id).first()
        if student is None:
            raise NotFound("Student not found.")
        if membership.role == UserRole.STUDENT and student.user_id != request.user.id:
            raise PermissionDenied("Students can only view their own attendance summary.")
        date_from = _parse_date(request.query_params.get("from"))
        date_to = _parse_date(request.query_params.get("to"))
        return Response(
            AttendanceService.summary(
                tenant,
                class_id=request.query_params.get("class_id"),
                date_from=date_from,
                date_to=date_to,
                student_user=student.user,
            )
        )
