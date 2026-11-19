"""REST API views for timetables (OCE-57 / M5.21)."""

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
from apps.users.permissions import PermissionKey, get_active_membership, has_institution_permission

from .models import TimetableAssignment
from .serializers import (
    TimetableAssignmentSerializer,
    TimetableCreateSerializer,
    TimetableUpdateSerializer,
)
from .services import TimetableService

MAX_PAGE_SIZE = 100


class BaseTimetableView(APIView):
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

    def require_manage(self, request):
        if not has_institution_permission(
            request.user, PermissionKey.CLASS_MANAGE, self.get_tenant(request)
        ):
            raise PermissionDenied("Only leadership can manage the timetable.")


class TimetableListCreateView(BaseTimetableView):
    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = TimetableService.scoped_queryset(tenant, request.user, membership)

        class_id = request.query_params.get("class_id")
        if class_id:
            queryset = queryset.filter(academic_class_id=class_id)
        teacher_id = request.query_params.get("teacher_membership_id")
        if teacher_id:
            queryset = queryset.filter(teacher_membership_id=teacher_id)
        period_id = request.query_params.get("period_id")
        if period_id:
            queryset = queryset.filter(period_id=period_id)
        academic_year_id = request.query_params.get("academic_year_id")
        if academic_year_id:
            queryset = queryset.filter(academic_year_id=academic_year_id)
        weekday = request.query_params.get("weekday")
        if weekday and weekday.isdigit():
            queryset = queryset.filter(weekday=int(weekday))
        subject_id = request.query_params.get("subject_id")
        if subject_id:
            queryset = queryset.filter(subject_id=subject_id)

        total = queryset.count()
        limit_raw = request.query_params.get("limit")
        limit = min(int(limit_raw), MAX_PAGE_SIZE) if limit_raw and limit_raw.isdigit() else 100
        offset_raw = request.query_params.get("offset")
        offset = int(offset_raw) if offset_raw and offset_raw.isdigit() else 0
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": TimetableAssignmentSerializer(page, many=True).data}
        )

    def post(self, request, *args, **kwargs):
        self.require_manage(request)
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        serializer = TimetableCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            assignment = TimetableService.create_assignment(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
                **data,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(
            TimetableAssignmentSerializer(assignment).data, status=status.HTTP_201_CREATED
        )


class TimetableDetailView(BaseTimetableView):
    def _get(self, request, assignment_id) -> TimetableAssignment:
        membership = self.get_membership(request)
        queryset = TimetableService.scoped_queryset(
            self.get_tenant(request), request.user, membership
        )
        assignment = queryset.filter(id=assignment_id).first()
        if assignment is None:
            raise NotFound("Timetable assignment not found.")
        return assignment

    def get(self, request, id, *args, **kwargs):
        return Response(TimetableAssignmentSerializer(self._get(request, id)).data)

    def patch(self, request, id, *args, **kwargs):
        self.require_manage(request)
        assignment = TimetableAssignment.all_objects.filter(
            institution=self.get_tenant(request), id=id
        ).first()
        if assignment is None:
            raise NotFound("Timetable assignment not found.")
        membership = self.get_membership(request)
        serializer = TimetableUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            assignment = TimetableService.update_assignment(
                assignment,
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
        return Response(TimetableAssignmentSerializer(assignment).data)

    def delete(self, request, id, *args, **kwargs):
        self.require_manage(request)
        assignment = TimetableAssignment.all_objects.filter(
            institution=self.get_tenant(request), id=id
        ).first()
        if assignment is None:
            raise NotFound("Timetable assignment not found.")
        membership = self.get_membership(request)
        TimetableService.delete_assignment(
            assignment,
            actor_user=request.user,
            actor_membership=membership,
            request_id=get_current_request_id() or "",
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        return Response(status=status.HTTP_204_NO_CONTENT)
