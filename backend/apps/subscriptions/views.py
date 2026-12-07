"""REST API views for subscription plans and institution entitlements (OCE-50).

Derived from:
- D06 Section 11, D07 Section 4.12
- D58 (owner isolation), D61 (institution read access), D64-D66
"""

from __future__ import annotations

import secrets

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Prefetch, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.models import Institution, InstitutionStatus
from apps.institutions.serializers import InstitutionSerializer
from apps.users.models import InstitutionMembership, MembershipStatus, UserRole
from apps.users.permissions import get_active_membership

from .constants import AssignmentStatus, PaymentStatus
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
                storage_limit_bytes=data.get("storage_limit_bytes"),
                unlimited_storage=data.get("unlimited_storage", False),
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
        storage_limit_bytes = (
            data["storage_limit_bytes"] if "storage_limit_bytes" in data else UNSET
        )

        try:
            plan = SubscriptionService.update_plan(
                plan,
                name=data.get("name"),
                price_amount=data.get("price_amount"),
                student_limit=student_limit,
                unlimited_students=data.get("unlimited_students"),
                storage_limit_bytes=storage_limit_bytes,
                unlimited_storage=data.get("unlimited_storage"),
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


# =============================================================================
# Payments (DEC-04): provider-neutral checkout and signed callbacks
# =============================================================================


def _resolve_institution(request):
    tenant = getattr(request, "tenant", None)
    if tenant is not None:
        return tenant
    raw = request.headers.get("X-Institution-ID") or request.query_params.get("institution_id")
    if not raw:
        return None
    if str(raw).isdigit():
        return Institution.objects.filter(id=int(raw)).first()
    return Institution.objects.filter(code=raw).first()


LEADERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)


class CheckoutView(APIView):
    """Start a plan purchase for the caller's institution."""

    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        from .models import PaymentTransaction
        from .payments import PaymentGatewayError, get_payment_gateway

        institution = _resolve_institution(request)
        if institution is None:
            return Response({"detail": "Institution context required."}, status=400)

        membership = get_active_membership(request.user, institution)
        if membership is None or membership.role not in LEADERSHIP_ROLES:
            return Response({"detail": "Institution leadership access required."}, status=403)

        plan_id = request.data.get("plan_id") or request.data.get("plan")
        plan = Plan.objects.filter(id=plan_id, is_active=True).first() if plan_id else None
        if plan is None:
            return Response({"detail": "Unknown or inactive plan."}, status=400)
        if plan.institution_type != institution.institution_type:
            return Response(
                {"detail": "This plan is not available for this institution type."}, status=400
            )

        # EPS requires a unique numeric merchantTransactionId (>= 10 digits).
        reference = f"{int(timezone.now().timestamp() * 1000)}{secrets.randbelow(10000):04d}"
        transaction = PaymentTransaction.objects.create(
            institution=institution,
            plan=plan,
            provider="mock",
            provider_reference=reference,
            amount=plan.price_amount,
            currency_code=plan.currency_code,
            created_by=request.user,
        )

        phone = "".join(ch for ch in (institution.contact_phone or "") if ch.isdigit())
        if phone.startswith("88"):
            phone = phone[2:]
        metadata = {
            "customer_order_id": reference,
            "customer_name": institution.name,
            "customer_email": institution.contact_email or getattr(request.user, "email", "") or "",
            "customer_phone": phone or "01700000000",
            "customer_address": institution.address or "Dhaka",
            "product_name": f"{plan.name} subscription",
        }
        try:
            session = get_payment_gateway().create_checkout(
                reference=reference,
                amount=transaction.amount,
                currency=transaction.currency_code,
                metadata=metadata,
            )
        except PaymentGatewayError:
            transaction.status = PaymentStatus.FAILED
            transaction.save(update_fields=["status", "updated_at"])
            return Response({"detail": "Payment provider is not configured."}, status=503)

        return Response(
            {
                "reference": session.reference,
                "checkout_url": session.checkout_url,
                "provider": session.provider,
                "amount": str(transaction.amount),
                "currency": transaction.currency_code,
                "status": transaction.status,
            },
            status=status.HTTP_201_CREATED,
        )


class PaymentCallbackView(APIView):
    """Signature-verified, idempotent gateway callback."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, *args, **kwargs):
        from django.db import transaction as db_transaction

        from .models import PaymentTransaction
        from .payments import (
            InvalidPayloadError,
            InvalidSignatureError,
            PaymentGatewayError,
            get_payment_gateway,
        )
        from .services import SubscriptionService

        try:
            event = get_payment_gateway().parse_callback(headers=request.headers, body=request.body)
        except (InvalidSignatureError, InvalidPayloadError):
            return Response({"detail": "Invalid callback."}, status=400)
        except PaymentGatewayError:
            return Response({"detail": "Payment provider is not configured."}, status=503)

        with db_transaction.atomic():
            txn = (
                PaymentTransaction.objects.select_for_update()
                .filter(provider_reference=event.reference)
                .first()
            )
            if txn is None:
                return Response({"detail": "Unknown payment reference."}, status=404)

            if txn.status == PaymentStatus.PAID:
                return Response({"status": txn.status, "idempotent": True}, status=200)

            if event.amount != txn.amount or event.currency != txn.currency_code:
                return Response({"detail": "Amount or currency mismatch."}, status=400)

            txn.callback_payload = event.raw
            if event.status == PaymentStatus.PAID:
                txn.status = PaymentStatus.PAID
                txn.paid_at = timezone.now()
                txn.save(update_fields=["status", "paid_at", "callback_payload", "updated_at"])
                if txn.institution.status == InstitutionStatus.PENDING:
                    txn.institution.status = InstitutionStatus.ACTIVE
                    txn.institution.save(update_fields=["status", "updated_at"])
                SubscriptionService.assign_plan(
                    institution=txn.institution,
                    plan=txn.plan,
                    actor_user=txn.created_by,
                    note=f"Verified payment {txn.provider_reference}",
                )
                return Response({"status": txn.status}, status=200)

            if event.status in (PaymentStatus.FAILED, PaymentStatus.CANCELLED):
                txn.status = event.status
                txn.save(update_fields=["status", "callback_payload", "updated_at"])
                return Response({"status": txn.status}, status=200)

            txn.save(update_fields=["callback_payload", "updated_at"])
            return Response({"status": txn.status}, status=200)


class PaymentHistoryView(APIView):
    """Payment attempts for the caller's institution (leadership only)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        from .models import PaymentTransaction
        from .serializers import PaymentTransactionSerializer

        institution = _resolve_institution(request)
        if institution is None:
            return Response({"detail": "Institution context required."}, status=400)
        membership = get_active_membership(request.user, institution)
        if membership is None or membership.role not in LEADERSHIP_ROLES:
            return Response({"detail": "Institution leadership access required."}, status=403)

        rows = PaymentTransaction.objects.filter(institution=institution).select_related("plan")
        return Response(PaymentTransactionSerializer(rows, many=True).data)


class EPSReturnView(APIView):
    """Browser return from EPS; always re-verified server-to-server."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, *args, **kwargs):
        from django.conf import settings as django_settings
        from django.db import transaction as db_transaction
        from django.http import HttpResponseRedirect

        from .models import PaymentTransaction
        from .payments import PaymentGatewayError, get_payment_gateway
        from .services import SubscriptionService

        if (getattr(django_settings, "PAYMENT_GATEWAY", "") or "mock").lower() != "eps":
            return Response({"detail": "EPS gateway is not enabled."}, status=404)

        reference = (
            request.query_params.get("merchantTransactionId")
            or request.query_params.get("MerchantTransactionId")
            or ""
        ).strip()
        app_base = (getattr(django_settings, "APP_BASE_URL", "") or "http://localhost:3000").rstrip(
            "/"
        )
        if not reference:
            return HttpResponseRedirect(f"{app_base}/settings?payment=failed")

        try:
            event = get_payment_gateway().verify_transaction(reference)
        except PaymentGatewayError:
            return HttpResponseRedirect(f"{app_base}/settings?payment=pending")

        with db_transaction.atomic():
            txn = (
                PaymentTransaction.objects.select_for_update()
                .filter(provider_reference=reference)
                .first()
            )
            if txn is None:
                return HttpResponseRedirect(f"{app_base}/settings?payment=failed")
            if txn.status == PaymentStatus.PAID:
                return HttpResponseRedirect(f"{app_base}/settings?payment=success")
            if event.amount != txn.amount or event.currency != txn.currency_code:
                return HttpResponseRedirect(f"{app_base}/settings?payment=failed")

            txn.callback_payload = event.raw
            if event.status == PaymentStatus.PAID:
                txn.status = PaymentStatus.PAID
                txn.paid_at = timezone.now()
                txn.save(update_fields=["status", "paid_at", "callback_payload", "updated_at"])
                if txn.institution.status == InstitutionStatus.PENDING:
                    txn.institution.status = InstitutionStatus.ACTIVE
                    txn.institution.save(update_fields=["status", "updated_at"])
                SubscriptionService.assign_plan(
                    institution=txn.institution,
                    plan=txn.plan,
                    actor_user=txn.created_by,
                    note=f"Verified EPS payment {txn.provider_reference}",
                )
                return HttpResponseRedirect(f"{app_base}/settings?payment=success")

            txn.status = event.status
            txn.save(update_fields=["status", "callback_payload", "updated_at"])
            return HttpResponseRedirect(f"{app_base}/settings?payment={event.status.lower()}")


class AvailablePlansView(APIView):
    """Active plans for the caller's institution type."""

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        from .serializers import AvailablePlanSerializer

        institution = _resolve_institution(request)
        if institution is None:
            return Response({"detail": "Institution context required."}, status=400)
        if get_active_membership(request.user, institution) is None:
            return Response({"detail": "Institution access required."}, status=403)
        plans = Plan.objects.filter(
            is_active=True, institution_type=institution.institution_type
        ).order_by("price_amount")
        return Response(AvailablePlanSerializer(plans, many=True).data)


class PublicPlansView(APIView):
    """Public list of active pricing plans for self-serve school/coaching onboarding."""

    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        queryset = (
            Plan.objects.filter(is_active=True)
            .prefetch_related("entitlement_grants__entitlement")
            .order_by("price_amount", "name")
        )
        institution_type = (request.query_params.get("institution_type") or "").strip().upper()
        if institution_type:
            queryset = queryset.filter(institution_type=institution_type)
        return Response(PlanSerializer(queryset, many=True).data, status=status.HTTP_200_OK)


class PendingPaymentView(APIView):
    """Return pending onboarding payment details for the caller's unpaid institution."""

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        from django.conf import settings as django_settings

        from .models import PaymentTransaction
        from .serializers import PaymentTransactionSerializer

        institution = _resolve_institution(request)
        if institution is None:
            membership = (
                InstitutionMembership.all_objects.filter(
                    user=request.user,
                    status=MembershipStatus.ACTIVE,
                    role__in=LEADERSHIP_ROLES,
                    institution__status=InstitutionStatus.PENDING,
                )
                .select_related("institution")
                .order_by("-is_primary", "id")
                .first()
            )
            institution = membership.institution if membership else None

        if institution is None:
            return Response(
                {
                    "payment_required": False,
                    "gateway": (getattr(django_settings, "PAYMENT_GATEWAY", "") or "mock").lower(),
                    "institution": None,
                    "payment": None,
                    "plan": None,
                    "available_plans": [],
                },
                status=status.HTTP_200_OK,
            )

        membership = get_active_membership(request.user, institution)
        if membership is None or membership.role not in LEADERSHIP_ROLES:
            return Response({"detail": "Institution leadership access required."}, status=403)

        pending_txn = (
            PaymentTransaction.objects.filter(institution=institution, status=PaymentStatus.PENDING)
            .select_related("plan")
            .order_by("-created_at")
            .first()
        )
        available_plans = (
            Plan.objects.filter(is_active=True, institution_type=institution.institution_type)
            .prefetch_related("entitlement_grants__entitlement")
            .order_by("price_amount", "name")
        )
        return Response(
            {
                "payment_required": institution.status == InstitutionStatus.PENDING,
                "gateway": (getattr(django_settings, "PAYMENT_GATEWAY", "") or "mock").lower(),
                "institution": InstitutionSerializer(institution).data,
                "payment": (
                    PaymentTransactionSerializer(pending_txn).data if pending_txn else None
                ),
                "plan": PlanSerializer(pending_txn.plan).data if pending_txn else None,
                "available_plans": PlanSerializer(available_plans, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class DemoPaymentConfirmView(APIView):
    """Complete a demo plan payment when PAYMENT_GATEWAY=mock (no live gateway credentials)."""

    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        from django.conf import settings as django_settings
        from django.db import transaction as db_transaction

        from .models import PaymentTransaction

        gateway = (getattr(django_settings, "PAYMENT_GATEWAY", "") or "mock").lower()
        if gateway != "mock":
            return Response(
                {"detail": "Demo payment is disabled when a live payment gateway is configured."},
                status=status.HTTP_403_FORBIDDEN,
            )

        reference = str(request.data.get("reference") or "").strip()
        plan_id = request.data.get("plan_id")
        method = str(request.data.get("method") or "DEMO_BKASH").strip()

        institution = _resolve_institution(request)
        if institution is None and reference:
            txn_preview = (
                PaymentTransaction.objects.filter(provider_reference=reference)
                .select_related("institution")
                .first()
            )
            institution = txn_preview.institution if txn_preview else None
        if institution is None:
            membership = (
                InstitutionMembership.all_objects.filter(
                    user=request.user,
                    status=MembershipStatus.ACTIVE,
                    role__in=LEADERSHIP_ROLES,
                    institution__status=InstitutionStatus.PENDING,
                )
                .select_related("institution")
                .order_by("-is_primary", "id")
                .first()
            )
            institution = membership.institution if membership else None

        if institution is None:
            return Response({"detail": "Institution context required."}, status=400)

        membership = get_active_membership(request.user, institution)
        if membership is None or membership.role not in LEADERSHIP_ROLES:
            return Response({"detail": "Institution leadership access required."}, status=403)

        with db_transaction.atomic():
            locked_institution = Institution.objects.select_for_update().get(pk=institution.pk)
            txn = None
            if reference:
                txn = (
                    PaymentTransaction.objects.select_for_update()
                    .filter(institution=locked_institution, provider_reference=reference)
                    .select_related("plan")
                    .first()
                )
            elif plan_id:
                plan = Plan.objects.filter(
                    id=plan_id,
                    is_active=True,
                    institution_type=locked_institution.institution_type,
                ).first()
                if plan is None:
                    return Response({"detail": "Unknown or inactive plan."}, status=400)
                txn = SubscriptionService.create_pending_payment(
                    institution=locked_institution,
                    plan=plan,
                    actor_user=request.user,
                )
            else:
                txn = (
                    PaymentTransaction.objects.select_for_update()
                    .filter(institution=locked_institution, status=PaymentStatus.PENDING)
                    .select_related("plan")
                    .order_by("-created_at")
                    .first()
                )

            if txn is None:
                return Response({"detail": "No pending payment found."}, status=404)

            if plan_id and str(txn.plan_id) != str(plan_id) and txn.status == PaymentStatus.PENDING:
                new_plan = Plan.objects.filter(
                    id=plan_id,
                    is_active=True,
                    institution_type=locked_institution.institution_type,
                ).first()
                if new_plan is None:
                    return Response({"detail": "Unknown or inactive plan."}, status=400)
                txn.plan = new_plan
                txn.amount = new_plan.price_amount
                txn.currency_code = new_plan.currency_code

            if txn.status != PaymentStatus.PAID:
                txn.status = PaymentStatus.PAID
                txn.paid_at = timezone.now()
                txn.callback_payload = {"demo": True, "method": method}
                txn.save(
                    update_fields=[
                        "plan",
                        "amount",
                        "currency_code",
                        "status",
                        "paid_at",
                        "callback_payload",
                        "updated_at",
                    ]
                )

            if locked_institution.status == InstitutionStatus.PENDING:
                locked_institution.status = InstitutionStatus.ACTIVE
                locked_institution.save(update_fields=["status", "updated_at"])

            SubscriptionService.assign_plan(
                institution=locked_institution,
                plan=txn.plan,
                actor_user=request.user,
                note=f"Demo payment ({method}) {txn.provider_reference}",
            )

        return Response(
            {
                "status": txn.status,
                "reference": txn.provider_reference,
                "institution": InstitutionSerializer(locked_institution).data,
                "plan": PlanSerializer(txn.plan).data,
            },
            status=status.HTTP_200_OK,
        )
