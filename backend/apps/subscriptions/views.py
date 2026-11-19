"""REST API views for subscription plans and institution entitlements (OCE-50).

Derived from:
- D06 Section 11, D07 Section 4.12
- D58 (owner isolation), D61 (institution read access), D64-D66
"""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Prefetch, Q
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, MembershipStatus
from apps.users.permissions import get_active_membership

from .constants import AssignmentStatus
from .exceptions import error_envelope
from .models import InstitutionPlanAssignment, Plan
from .permissions import IsPlatformOwner
from .serializers import (
    AssignPlanSerializer,
    EntitlementSnapshotSerializer,
    InstitutionPlanAssignmentSerializer,
    InstitutionPlanSummarySerializer,
    PlanEntitlementsSerializer,
    PlanSerializer,
    PlanWriteSerializer,
)
from .services import UNSET, SubscriptionService

MAX_PAGE_SIZE = 100


def _parse_pagination(request) -> tuple[int, int]:
    limit_raw = request.query_params.get("limit")
    offset_raw = request.query_params.get("offset")
    limit = min(int(limit_raw), MAX_PAGE_SIZE) if limit_raw and limit_raw.isdigit() else 50
    offset = int(offset_raw) if offset_raw and offset_raw.isdigit() else 0
    return limit, offset


def _plan_or_404(pk) -> Plan:
    plan = Plan.objects.filter(pk=pk).first()
    if plan is None:
        raise NotFound(error_envelope("PLAN_NOT_FOUND", "Plan not found."))
    return plan


def _institution_or_404(pk) -> Institution:
    institution = Institution.objects.filter(pk=pk).first()
    if institution is None:
        raise NotFound(error_envelope("INSTITUTION_NOT_FOUND", "Institution not found."))
    return institution


def _audit_context(request) -> dict:
    return {
        "actor_user": request.user,
        "request_id": get_current_request_id() or "",
        "ip_address": request.META.get("REMOTE_ADDR"),
    }


class PlatformOwnerView(APIView):
    """Base view for the narrow owner control area; ignores institution context."""

    permission_classes = [IsAuthenticated, IsPlatformOwner]


class PlanListCreateView(PlatformOwnerView):
    """List or create plan definitions."""

    def get(self, request, *args, **kwargs):
        queryset = Plan.objects.all().prefetch_related("entitlement_grants__entitlement")

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(code__icontains=search) | Q(name__icontains=search))

        institution_type = request.query_params.get("institution_type")
        if institution_type:
            queryset = queryset.filter(institution_type=institution_type.upper())

        is_active = request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1"))

        total = queryset.count()
        limit, offset = _parse_pagination(request)
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": PlanSerializer(page, many=True).data},
            status=status.HTTP_200_OK,
        )

    def post(self, request, *args, **kwargs):
        serializer = PlanWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        missing = [
            field
            for field in ("code", "name", "institution_type", "price_amount")
            if field not in data
        ]
        if missing:
            raise DRFValidationError({field: "This field is required." for field in missing})

        try:
            plan = SubscriptionService.create_plan(
                code=data["code"],
                name=data["name"],
                institution_type=data["institution_type"],
                price_amount=data["price_amount"],
                student_limit=data.get("student_limit"),
                unlimited_students=data.get("unlimited_students", False),
                is_active=data.get("is_active", True),
                entitlements=data.get("entitlements"),
                **_audit_context(request),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(PlanSerializer(plan).data, status=status.HTTP_201_CREATED)


class PlanDetailView(PlatformOwnerView):
    """Read or update a plan definition in place (D65)."""

    def _get_plan(self, pk) -> Plan:
        return _plan_or_404(pk)

    def get(self, request, pk, *args, **kwargs):
        plan = self._get_plan(pk)
        return Response(PlanSerializer(plan).data, status=status.HTTP_200_OK)

    def patch(self, request, pk, *args, **kwargs):
        plan = self._get_plan(pk)
        serializer = PlanWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if "institution_type" in data or "code" in data:
            raise DRFValidationError(
                {"institution_type": "Plan code and institution type are immutable."}
            )

        student_limit = data["student_limit"] if "student_limit" in data else UNSET

        try:
            plan = SubscriptionService.update_plan(
                plan,
                name=data.get("name"),
                price_amount=data.get("price_amount"),
                student_limit=student_limit,
                unlimited_students=data.get("unlimited_students"),
                is_active=data.get("is_active"),
                entitlements=data.get("entitlements"),
                **_audit_context(request),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(PlanSerializer(plan).data, status=status.HTTP_200_OK)


class PlanEntitlementsView(PlatformOwnerView):
    """Replace entitlement flags for one plan (D66)."""

    def put(self, request, pk, *args, **kwargs):
        plan = _plan_or_404(pk)
        serializer = PlanEntitlementsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            plan = SubscriptionService.set_entitlements(
                plan,
                serializer.validated_data["entitlements"],
                **_audit_context(request),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(PlanSerializer(plan).data, status=status.HTTP_200_OK)


class InstitutionListView(PlatformOwnerView):
    """Search institutions and show their current plan assignment."""

    def get(self, request, *args, **kwargs):
        active_assignments = InstitutionPlanAssignment.objects.filter(
            status=AssignmentStatus.ACTIVE
        ).select_related("plan")
        queryset = Institution.objects.prefetch_related(
            Prefetch(
                "plan_assignments",
                queryset=active_assignments,
                to_attr="active_plan_assignment",
            )
        )

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(name__icontains=search) | Q(code__icontains=search))

        institution_type = request.query_params.get("institution_type")
        if institution_type:
            queryset = queryset.filter(institution_type=institution_type.upper())

        total = queryset.count()
        limit, offset = _parse_pagination(request)
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": InstitutionPlanSummarySerializer(page, many=True).data},
            status=status.HTTP_200_OK,
        )


class InstitutionPlanAssignmentsView(PlatformOwnerView):
    """Read assignment history or assign a plan to an institution (D64)."""

    def _get_institution(self, institution_id) -> Institution:
        return _institution_or_404(institution_id)

    def get(self, request, institution_id, *args, **kwargs):
        institution = self._get_institution(institution_id)
        queryset = institution.plan_assignments.select_related(
            "plan", "assigned_by_owner"
        ).order_by("-effective_from", "-created_at")

        total = queryset.count()
        limit, offset = _parse_pagination(request)
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": InstitutionPlanAssignmentSerializer(page, many=True).data},
            status=status.HTTP_200_OK,
        )

    def post(self, request, institution_id, *args, **kwargs):
        institution = self._get_institution(institution_id)
        serializer = AssignPlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        plan = _plan_or_404(serializer.validated_data["plan_id"])

        try:
            assignment = SubscriptionService.assign_plan(
                institution=institution,
                plan=plan,
                note=serializer.validated_data.get("note", ""),
                **_audit_context(request),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        return Response(
            InstitutionPlanAssignmentSerializer(assignment).data,
            status=status.HTTP_201_CREATED,
        )


class InstitutionEntitlementsView(APIView):
    """Institution-scoped read-only plan and entitlement snapshot (D61)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            institution_id = request.headers.get("X-Institution-ID") or request.query_params.get(
                "institution_id"
            )
            if institution_id:
                tenant = (
                    Institution.objects.filter(id=int(institution_id)).first()
                    if str(institution_id).isdigit()
                    else Institution.objects.filter(code=institution_id).first()
                )
            else:
                membership = (
                    InstitutionMembership.all_objects.filter(
                        user=request.user, status=MembershipStatus.ACTIVE
                    )
                    .select_related("institution")
                    .order_by("-is_primary", "id")
                    .first()
                )
                tenant = membership.institution if membership else None

        if tenant is None:
            return Response(
                error_envelope("TENANT_REQUIRED", "Active institution context is required."),
                status=status.HTTP_400_BAD_REQUEST,
            )

        if get_active_membership(request.user, tenant) is None:
            return Response(
                error_envelope("TENANT_ACCESS_DENIED", "No active membership in this institution."),
                status=status.HTTP_403_FORBIDDEN,
            )

        snapshot = SubscriptionService.snapshot(tenant)
        return Response(
            EntitlementSnapshotSerializer(snapshot).data,
            status=status.HTTP_200_OK,
        )
