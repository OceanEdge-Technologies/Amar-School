"""REST API views for dead-letter task inspection and manual replay (M4.1, OCE-71)."""

from __future__ import annotations

from celery import current_app
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.audit.models import AuditSource
from apps.common.audit.services import record_audit_event
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution
from apps.users.permissions import HasInstitutionPermission, PermissionKey

from .models import DeadLetterStatus, DeadLetterTask
from .serializers import DeadLetterTaskFilterSerializer, DeadLetterTaskSerializer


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


class DeadLetterTaskListView(BaseTenantView):
    """List dead-letter tasks scoped to the active institution (M4.1, OCE-71).

    Requires authentication and AUDIT_VIEW permission on the active institution.
    """

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.AUDIT_VIEW

    def get(self, request, institution_id):
        filter_serializer = DeadLetterTaskFilterSerializer(data=request.query_params)
        filter_serializer.is_valid(raise_exception=True)
        filters = filter_serializer.validated_data

        with tenant_context(request.tenant.id):
            qs = DeadLetterTask.objects.filter(institution=request.tenant)

            if "status" in filters:
                qs = qs.filter(status=filters["status"])
            if "task_name" in filters:
                qs = qs.filter(task_name=filters["task_name"])
            if "queue" in filters:
                qs = qs.filter(queue=filters["queue"])

            total_count = qs.count()
            limit = filters.get("limit", 20)
            offset = filters.get("offset", 0)

            results = qs[offset : offset + limit]
            serializer = DeadLetterTaskSerializer(results, many=True)

            return Response(
                {
                    "count": total_count,
                    "limit": limit,
                    "offset": offset,
                    "results": serializer.data,
                },
                status=status.HTTP_200_OK,
            )


class DeadLetterTaskDetailView(BaseTenantView):
    """Retrieve details of a single dead-letter task (M4.1, OCE-71)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.AUDIT_VIEW

    def get(self, request, institution_id, id):
        with tenant_context(request.tenant.id):
            dead_letter = generics.get_object_or_404(
                DeadLetterTask, id=id, institution=request.tenant
            )
            return Response(DeadLetterTaskSerializer(dead_letter).data, status=status.HTTP_200_OK)


class DeadLetterTaskRetryView(BaseTenantView):
    """Replay a dead-lettered background task (M4.1, OCE-71)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.AUDIT_VIEW

    def post(self, request, institution_id, id):
        with tenant_context(request.tenant.id):
            dead_letter = generics.get_object_or_404(
                DeadLetterTask, id=id, institution=request.tenant
            )

            # Re-enqueue the task using Celery current_app
            headers = {
                "tenant_id": request.tenant.id,
                "correlation_id": dead_letter.correlation_id
                or getattr(request, "request_id", "retry"),
            }

            try:
                current_app.send_task(
                    dead_letter.task_name,
                    args=dead_letter.args,
                    kwargs=dead_letter.kwargs,
                    queue=dead_letter.queue or "default",
                    headers=headers,
                )

                dead_letter.status = DeadLetterStatus.RETRYING
                dead_letter.save(update_fields=["status", "updated_at"])

                # Record structured audit event for task retry
                record_audit_event(
                    action_code="task.retried",
                    institution=request.tenant,
                    actor_user=request.user,
                    entity_type="dead_letter_task",
                    entity_id=str(dead_letter.id),
                    source=AuditSource.API,
                    request_id=getattr(request, "request_id", None),
                    metadata={
                        "task_name": dead_letter.task_name,
                        "task_id": dead_letter.task_id,
                        "retried_by": str(request.user.id),
                    },
                )

                return Response(
                    {
                        "message": f"Task '{dead_letter.task_name}' successfully re-enqueued.",
                        "dead_letter": DeadLetterTaskSerializer(dead_letter).data,
                    },
                    status=status.HTTP_200_OK,
                )
            except Exception as exc:
                return Response(
                    {"error": f"Failed to re-enqueue task: {exc}"},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
