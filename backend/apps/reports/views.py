"""REST API views for reports and analytics (OCE-49 / M5.13)."""

from __future__ import annotations

import datetime

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics
from rest_framework.exceptions import PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.permissions import HasInstitutionPermission, PermissionKey, get_active_membership

from .services import ReportService


def _parse_date(value):
    if not value:
        return None
    try:
        return datetime.date.fromisoformat(value)
    except ValueError as exc:
        raise DRFValidationError({"date": "Use YYYY-MM-DD."}) from exc


class BaseReportView(APIView):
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


class ReportSummaryView(BaseReportView):
    required_permission = PermissionKey.REPORTS_VIEW

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        try:
            payload = ReportService.summary(
                tenant,
                academic_year_id=request.query_params.get("academic_year_id"),
                class_id=request.query_params.get("class_id"),
                date_from=_parse_date(request.query_params.get("from")),
                date_to=_parse_date(request.query_params.get("to")),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(payload)


class MonthlyAttendanceReportView(BaseReportView):
    required_permission = PermissionKey.REPORTS_VIEW

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        month = request.query_params.get("month", "")
        try:
            payload = ReportService.monthly_attendance(
                tenant,
                month=month,
                class_id=request.query_params.get("class_id"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        record_audit_event(
            action_code="report.monthly_viewed",
            entity_type="attendance_report",
            entity_id=f"{tenant.id}:{payload['month']}",
            institution=tenant,
            actor_user=request.user,
            actor_membership=membership,
            request_id=get_current_request_id() or "",
            ip_address=request.META.get("REMOTE_ADDR"),
            after_data={
                "month": payload["month"],
                "class_id": request.query_params.get("class_id"),
                "count": payload["count"],
            },
        )
        return Response(payload)
