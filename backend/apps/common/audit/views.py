"""REST API views for central audit log inspection (M3.7, OCE-69)."""

from __future__ import annotations

from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.institutions.models import Institution
from apps.users.permissions import HasInstitutionPermission, PermissionKey

from .serializers import AuditEventSerializer
from .services import get_audit_trail


class BaseTenantView(APIView):
    """Base API view providing tenant context resolution from URL kwargs."""

    def initial(self, request, *args, **kwargs):
        inst_id = kwargs.get("institution_id")
        if inst_id:
            if str(inst_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(inst_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=inst_id)
        super().initial(request, *args, **kwargs)


class InstitutionAuditLogListView(BaseTenantView):
    """List audit log entries scoped strictly to an institution (M3.7, OCE-69).

    Requires authentication and AUDIT_VIEW permission on the active institution.
    """

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.AUDIT_VIEW

    def get(self, request, institution_id):
        tenant = request.tenant

        action_code = request.query_params.get("action_code")
        entity_type = request.query_params.get("entity_type")
        entity_id = request.query_params.get("entity_id")
        actor_user_id = request.query_params.get("actor_user_id")
        source = request.query_params.get("source")
        start_date = request.query_params.get("start_date")
        end_date = request.query_params.get("end_date")
        request_id = request.query_params.get("request_id")

        qs = get_audit_trail(
            institution_id=tenant.id,
            action_code=action_code,
            entity_type=entity_type,
            entity_id=entity_id,
            actor_user_id=actor_user_id,
            source=source,
            start_date=start_date,
            end_date=end_date,
            request_id=request_id,
        )

        # Pagination support
        limit_param = request.query_params.get("limit")
        offset_param = request.query_params.get("offset")
        if limit_param and limit_param.isdigit():
            limit = min(int(limit_param), 100)
            offset = int(offset_param) if offset_param and offset_param.isdigit() else 0
            qs = qs[offset : offset + limit]
        elif offset_param and offset_param.isdigit():
            offset = int(offset_param)
            qs = qs[offset : offset + 50]

        serializer = AuditEventSerializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)
