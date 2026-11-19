"""REST API views for leave workflows (OCE-46 / M5.10)."""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.models import Institution
from apps.users.models import UserRole
from apps.users.permissions import (
    PermissionKey,
    get_active_membership,
    has_institution_permission,
)

from .models import LeaveApplicantType, LeaveApplication
from .serializers import (
    LeaveApplicationDetailSerializer,
    LeaveApplicationSerializer,
    LeaveCreateSerializer,
    LeaveDecisionCreateSerializer,
)
from .services import LeaveService

MAX_PAGE_SIZE = 100


def _parse_limit(request, default: int = 50) -> int:
    raw = request.query_params.get("limit")
    return min(int(raw), MAX_PAGE_SIZE) if raw and raw.isdigit() else default


def _parse_offset(request) -> int:
    raw = request.query_params.get("offset")
    return int(raw) if raw and raw.isdigit() else 0


class BaseLeaveView(APIView):
    permission_classes = [IsAuthenticated]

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

    def _get_leave(self, request, leave_id) -> LeaveApplication:
        membership = self.get_membership(request)
        queryset = LeaveService.scoped_queryset(self.get_tenant(request), request.user, membership)
        leave = queryset.filter(id=leave_id).first()
        if leave is None:
            raise NotFound("Leave application not found.")
        return leave


class LeaveListCreateView(BaseLeaveView):
    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = LeaveService.scoped_queryset(tenant, request.user, membership)

        status_value = request.query_params.get("status")
        if status_value:
            queryset = queryset.filter(status=status_value.upper())
        applicant_type = request.query_params.get("applicant_type")
        if applicant_type:
            queryset = queryset.filter(applicant_type=applicant_type.upper())
        start = request.query_params.get("from")
        if start:
            queryset = queryset.filter(end_date__gte=start)
        end = request.query_params.get("to")
        if end:
            queryset = queryset.filter(start_date__lte=end)
        search = request.query_params.get("search", "").strip()
        if search:
            from django.db.models import Q

            queryset = queryset.filter(
                Q(applicant_membership__user__name__icontains=search)
                | Q(student_profile__name_bn__icontains=search)
                | Q(student_profile__name_en__icontains=search)
                | Q(reason__icontains=search)
            ).distinct()

        total = queryset.count()
        limit = _parse_limit(request)
        offset = _parse_offset(request)
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": LeaveApplicationSerializer(page, many=True).data}
        )

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        serializer = LeaveCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if membership.role == UserRole.STUDENT:
            required = PermissionKey.LEAVE_STUDENT_SUBMIT
            submitter = LeaveService.submit_for_student
        elif membership.role == UserRole.TEACHER:
            required = PermissionKey.LEAVE_TEACHER_SUBMIT
            submitter = LeaveService.submit_for_teacher
        else:
            raise PermissionDenied("This role cannot submit leave applications.")

        if not has_institution_permission(request.user, required, tenant):
            raise PermissionDenied("You cannot submit this leave type.")

        try:
            leave = submitter(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                start_date=data["start_date"],
                end_date=data["end_date"],
                reason=data["reason"],
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(
            LeaveApplicationDetailSerializer(leave).data, status=status.HTTP_201_CREATED
        )


class LeaveDetailView(BaseLeaveView):
    def get(self, request, id, *args, **kwargs):
        leave = self._get_leave(request, id)
        return Response(LeaveApplicationDetailSerializer(leave).data)


class LeaveDecisionView(BaseLeaveView):
    decision = "APPROVED"

    def post(self, request, id, *args, **kwargs):
        leave = self._get_leave(request, id)
        membership = self.get_membership(request)
        serializer = LeaveDecisionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        required = (
            PermissionKey.LEAVE_STUDENT_DECIDE
            if leave.applicant_type == LeaveApplicantType.STUDENT
            else PermissionKey.LEAVE_TEACHER_DECIDE
        )
        if not has_institution_permission(request.user, required, leave.institution):
            raise PermissionDenied("You cannot decide this leave request.")

        try:
            leave = LeaveService.decide(
                leave,
                decision=self.decision,
                comment=serializer.validated_data.get("comment", ""),
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(LeaveApplicationDetailSerializer(leave).data)


class LeaveApproveView(LeaveDecisionView):
    decision = "APPROVED"


class LeaveRejectView(LeaveDecisionView):
    decision = "REJECTED"


class LeaveWithdrawView(BaseLeaveView):
    def post(self, request, id, *args, **kwargs):
        leave = self._get_leave(request, id)
        membership = self.get_membership(request)
        try:
            leave = LeaveService.withdraw(
                leave,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(LeaveApplicationDetailSerializer(leave).data)


class LeaveHistoryView(BaseLeaveView):
    def get(self, request, id, *args, **kwargs):
        leave = self._get_leave(request, id)
        return Response(
            {
                "leave_id": str(leave.id),
                "status": leave.status,
                "decisions": LeaveApplicationDetailSerializer(leave).data["decisions"],
            }
        )
