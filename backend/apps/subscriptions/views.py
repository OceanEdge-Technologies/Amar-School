"""REST API views for subscription plans and institution entitlements (OCE-50).

Derived from:
- D06 Section 11, D07 Section 4.12
- D58 (owner isolation), D61 (institution read access), D64-D66
"""

from __future__ import annotations

import secrets
from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, Max, OuterRef, Prefetch, Q, Subquery, Sum
from django.db.models.functions import Coalesce, TruncMonth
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
    InstitutionControlSerializer,
    InstitutionPlanAssignmentSerializer,
    InstitutionPlanSummarySerializer,
    ManualPaymentSerializer,
    PaymentTransactionSerializer,
    PlanEntitlementsSerializer,
    PlanSerializer,
    PlanWriteSerializer,
    RenewSubscriptionSerializer,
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
    """Search institutions and show their current plan assignment, expiry & income."""

    def get(self, request, *args, **kwargs):
        from apps.students.models import StudentProfile

        from .constants import COUNTED_STUDENT_STATUSES
        from .models import PaymentTransaction

        active_assignments = InstitutionPlanAssignment.objects.filter(
            status=AssignmentStatus.ACTIVE
        ).select_related("plan")

        student_subq = (
            StudentProfile.all_objects.filter(
                institution_id=OuterRef("pk"),
                is_archived=False,
                status__in=COUNTED_STUDENT_STATUSES,
            )
            .values("institution_id")
            .annotate(cnt=Count("id"))
            .values("cnt")[:1]
        )
        teacher_subq = (
            InstitutionMembership.all_objects.filter(
                institution_id=OuterRef("pk"),
                status=MembershipStatus.ACTIVE,
                role__in=[UserRole.TEACHER, UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR],
            )
            .values("institution_id")
            .annotate(cnt=Count("id"))
            .values("cnt")[:1]
        )
        paid_total_subq = (
            PaymentTransaction.objects.filter(
                institution_id=OuterRef("pk"),
                status=PaymentStatus.PAID,
            )
            .values("institution_id")
            .annotate(total=Sum("amount"))
            .values("total")[:1]
        )
        last_paid_subq = (
            PaymentTransaction.objects.filter(
                institution_id=OuterRef("pk"),
                status=PaymentStatus.PAID,
            )
            .values("institution_id")
            .annotate(latest=Max("paid_at"))
            .values("latest")[:1]
        )

        queryset = (
            Institution.objects.prefetch_related(
                Prefetch(
                    "plan_assignments",
                    queryset=active_assignments,
                    to_attr="active_plan_assignment",
                )
            )
            .annotate(
                annotated_student_count=Coalesce(Subquery(student_subq), 0),
                annotated_teacher_count=Coalesce(Subquery(teacher_subq), 0),
                annotated_total_paid=Coalesce(Subquery(paid_total_subq), Decimal("0.00")),
                annotated_last_paid_at=Subquery(last_paid_subq),
            )
            .order_by("name")
        )

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(code__icontains=search)
                | Q(contact_phone__icontains=search)
            )

        institution_type = request.query_params.get("institution_type")
        if institution_type:
            queryset = queryset.filter(institution_type=institution_type.upper())

        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())

        expiry_filter = (request.query_params.get("expiry") or "").strip().lower()
        now = timezone.now()
        if expiry_filter == "expired":
            queryset = queryset.filter(
                plan_assignments__status=AssignmentStatus.ACTIVE,
                plan_assignments__effective_to__isnull=False,
                plan_assignments__effective_to__lte=now,
            ).distinct()
        elif expiry_filter == "expiring_soon":
            queryset = queryset.filter(
                plan_assignments__status=AssignmentStatus.ACTIVE,
                plan_assignments__effective_to__isnull=False,
                plan_assignments__effective_to__gt=now,
                plan_assignments__effective_to__lte=now + timedelta(days=7),
            ).distinct()
        elif expiry_filter == "active":
            queryset = (
                queryset.filter(
                    plan_assignments__status=AssignmentStatus.ACTIVE,
                )
                .filter(
                    Q(plan_assignments__effective_to__isnull=True)
                    | Q(plan_assignments__effective_to__gt=now)
                )
                .distinct()
            )
        elif expiry_filter == "no_plan":
            queryset = queryset.exclude(plan_assignments__status=AssignmentStatus.ACTIVE)

        total = queryset.count()
        limit, offset = _parse_pagination(request)
        page = queryset[offset : offset + limit]
        return Response(
            {"count": total, "results": InstitutionPlanSummarySerializer(page, many=True).data},
            status=status.HTTP_200_OK,
        )


class PlatformOverviewView(PlatformOwnerView):
    """Owner SaaS dashboard metrics: income, expiry radar, institution & user stats."""

    def get(self, request, *args, **kwargs):
        from apps.students.models import StudentProfile
        from apps.users.models import User, UserStatus

        from .constants import COUNTED_STUDENT_STATUSES
        from .models import PaymentTransaction

        now = timezone.now()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        thirty_days_ago = now - timedelta(days=30)
        six_months_ago = (month_start - timedelta(days=150)).replace(day=1)

        paid_qs = PaymentTransaction.objects.filter(status=PaymentStatus.PAID)
        pending_qs = PaymentTransaction.objects.filter(status=PaymentStatus.PENDING)

        total_revenue = paid_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        this_month_revenue = paid_qs.filter(paid_at__gte=month_start).aggregate(
            total=Sum("amount")
        )["total"] or Decimal("0.00")
        last_30_days_revenue = paid_qs.filter(paid_at__gte=thirty_days_ago).aggregate(
            total=Sum("amount")
        )["total"] or Decimal("0.00")
        today_revenue = paid_qs.filter(paid_at__gte=today_start).aggregate(total=Sum("amount"))[
            "total"
        ] or Decimal("0.00")
        pending_amount = pending_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

        trend_rows = (
            paid_qs.filter(paid_at__gte=six_months_ago)
            .annotate(month=TruncMonth("paid_at"))
            .values("month")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("month")
        )
        monthly_trend = [
            {
                "month": row["month"].strftime("%Y-%m") if row["month"] else "",
                "label": row["month"].strftime("%b %Y") if row["month"] else "",
                "total": f"{row['total']:.2f}",
                "count": row["count"],
            }
            for row in trend_rows
        ]

        inst_counts = {
            "total": Institution.objects.count(),
            "active": Institution.objects.filter(status=InstitutionStatus.ACTIVE).count(),
            "pending": Institution.objects.filter(status=InstitutionStatus.PENDING).count(),
            "suspended": Institution.objects.filter(status=InstitutionStatus.SUSPENDED).count(),
            "expired_subscriptions": InstitutionPlanAssignment.objects.filter(
                status=AssignmentStatus.ACTIVE,
                effective_to__isnull=False,
                effective_to__lte=now,
            ).count(),
            "expiring_soon_count": InstitutionPlanAssignment.objects.filter(
                status=AssignmentStatus.ACTIVE,
                effective_to__isnull=False,
                effective_to__gt=now,
                effective_to__lte=now + timedelta(days=7),
            ).count(),
            "no_plan_count": Institution.objects.exclude(
                plan_assignments__status=AssignmentStatus.ACTIVE
            ).count(),
        }

        user_counts = {
            "total_users": User.objects.count(),
            "active_users": User.objects.filter(status=UserStatus.ACTIVE, is_active=True).count(),
            "staff_users": User.objects.filter(Q(is_staff=True) | Q(is_superuser=True)).count(),
            "total_students": StudentProfile.all_objects.filter(
                is_archived=False, status__in=COUNTED_STUDENT_STATUSES
            ).count(),
            "total_teachers": InstitutionMembership.all_objects.filter(
                status=MembershipStatus.ACTIVE,
                role__in=[UserRole.TEACHER, UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR],
            ).count(),
        }

        attention_ids = list(
            InstitutionPlanAssignment.objects.filter(
                status=AssignmentStatus.ACTIVE,
                effective_to__isnull=False,
                effective_to__lte=now + timedelta(days=14),
            )
            .order_by("effective_to")
            .values_list("institution_id", flat=True)[:10]
        )
        active_assignments = InstitutionPlanAssignment.objects.filter(
            status=AssignmentStatus.ACTIVE
        ).select_related("plan")
        attention_insts = list(
            Institution.objects.filter(id__in=attention_ids).prefetch_related(
                Prefetch(
                    "plan_assignments",
                    queryset=active_assignments,
                    to_attr="active_plan_assignment",
                )
            )
        )
        attention_order = {inst_id: idx for idx, inst_id in enumerate(attention_ids)}
        attention_insts.sort(key=lambda inst: attention_order.get(inst.id, 999))

        recent_payments = PaymentTransaction.objects.select_related("institution", "plan").order_by(
            "-created_at"
        )[:8]

        return Response(
            {
                "income": {
                    "currency_code": "BDT",
                    "total_revenue": f"{total_revenue:.2f}",
                    "this_month_revenue": f"{this_month_revenue:.2f}",
                    "last_30_days_revenue": f"{last_30_days_revenue:.2f}",
                    "today_revenue": f"{today_revenue:.2f}",
                    "pending_amount": f"{pending_amount:.2f}",
                    "paid_count": paid_qs.count(),
                    "pending_count": pending_qs.count(),
                    "monthly_trend": monthly_trend,
                },
                "institutions": inst_counts,
                "users": user_counts,
                "attention_institutions": InstitutionPlanSummarySerializer(
                    attention_insts, many=True
                ).data,
                "recent_payments": PaymentTransactionSerializer(recent_payments, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class InstitutionRenewView(PlatformOwnerView):
    """Renew or extend an institution's subscription and optionally record payment."""

    def post(self, request, institution_id, *args, **kwargs):
        institution = _institution_or_404(institution_id)
        serializer = RenewSubscriptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        plan = _plan_or_404(data["plan_id"]) if data.get("plan_id") else None

        try:
            assignment, txn = SubscriptionService.renew_or_extend(
                institution=institution,
                duration_days=data.get("duration_days"),
                effective_to=data.get("effective_to"),
                plan=plan,
                record_payment=data.get("record_payment", True),
                payment_amount=data.get("payment_amount"),
                payment_method=data.get("payment_method", "MANUAL"),
                note=data.get("note", ""),
                reactivate_institution=data.get("reactivate_institution", True),
                **_audit_context(request),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        institution.refresh_from_db()
        return Response(
            {
                "assignment": InstitutionPlanAssignmentSerializer(assignment).data,
                "payment": PaymentTransactionSerializer(txn).data if txn else None,
                "institution_status": institution.status,
            },
            status=status.HTTP_200_OK,
        )


class InstitutionControlView(PlatformOwnerView):
    """Update institution status, basic contact details, or active expiry date."""

    def patch(self, request, institution_id, *args, **kwargs):
        from apps.common.audit.services import record_audit_event

        institution = _institution_or_404(institution_id)
        serializer = InstitutionControlSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        update_fields = []
        before_status = institution.status
        for field in ("status", "name", "contact_phone", "contact_email"):
            if field in data:
                setattr(institution, field, data[field])
                update_fields.append(field)

        if update_fields:
            institution.save(update_fields=[*update_fields, "updated_at"])
            if "status" in data and data["status"] != before_status:
                record_audit_event(
                    action_code="institution.status.updated",
                    entity_type="institution",
                    entity_id=str(institution.id),
                    institution=institution,
                    before_data={"status": before_status},
                    after_data={"status": institution.status},
                    **_audit_context(request),
                )

        if data.get("clear_expiry") or "effective_to" in data:
            target_expiry = None if data.get("clear_expiry") else data.get("effective_to")
            try:
                SubscriptionService.update_subscription_expiry(
                    institution=institution,
                    effective_to=target_expiry,
                    note=data.get("note", ""),
                    **_audit_context(request),
                )
            except DjangoValidationError as exc:
                raise DRFValidationError(
                    exc.message_dict if hasattr(exc, "message_dict") else exc.messages
                ) from exc

        active_assignments = InstitutionPlanAssignment.objects.filter(
            status=AssignmentStatus.ACTIVE
        ).select_related("plan")
        refreshed = Institution.objects.prefetch_related(
            Prefetch(
                "plan_assignments",
                queryset=active_assignments,
                to_attr="active_plan_assignment",
            )
        ).get(pk=institution.pk)
        return Response(InstitutionPlanSummarySerializer(refreshed).data, status=status.HTTP_200_OK)


class PlatformPaymentsView(PlatformOwnerView):
    """List all subscription payment transactions or record a manual payment."""

    def get(self, request, *args, **kwargs):
        from .models import PaymentTransaction

        queryset = PaymentTransaction.objects.select_related("institution", "plan").order_by(
            "-created_at"
        )
        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())
        institution_id = request.query_params.get("institution_id")
        if institution_id and institution_id.isdigit():
            queryset = queryset.filter(institution_id=int(institution_id))
        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(provider_reference__icontains=search)
                | Q(institution__name__icontains=search)
                | Q(institution__code__icontains=search)
                | Q(plan__name__icontains=search)
            )

        total = queryset.count()
        paid_sum = queryset.filter(status=PaymentStatus.PAID).aggregate(total=Sum("amount"))[
            "total"
        ] or Decimal("0.00")
        limit, offset = _parse_pagination(request)
        page = queryset[offset : offset + limit]
        return Response(
            {
                "count": total,
                "total_paid_filtered": f"{paid_sum:.2f}",
                "results": PaymentTransactionSerializer(page, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request, *args, **kwargs):
        serializer = ManualPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        institution = _institution_or_404(data["institution_id"])
        active_assignment = SubscriptionService.get_active_assignment(institution)
        if data.get("plan_id"):
            plan = _plan_or_404(data["plan_id"])
        elif active_assignment is not None:
            plan = active_assignment.plan
        else:
            raise DRFValidationError({"plan_id": "Select a pricing plan for this payment."})

        amount = data.get("amount") if data.get("amount") is not None else plan.price_amount
        txn = SubscriptionService.record_manual_payment(
            institution=institution,
            plan=plan,
            amount=amount,
            provider=data.get("provider", "manual"),
            mark_paid=data.get("mark_paid", True),
            note=data.get("note", ""),
            **_audit_context(request),
        )
        if data.get("mark_paid", True) and data.get("extend_days"):
            SubscriptionService.renew_or_extend(
                institution=institution,
                duration_days=data["extend_days"],
                plan=plan,
                record_payment=False,
                note=f"Extended via payment {txn.provider_reference}",
                **_audit_context(request),
            )
        return Response(PaymentTransactionSerializer(txn).data, status=status.HTTP_201_CREATED)


class PlatformPaymentMarkPaidView(PlatformOwnerView):
    """Confirm a pending payment transaction and optionally extend subscription."""

    def post(self, request, pk, *args, **kwargs):
        from .models import PaymentTransaction

        payment = (
            PaymentTransaction.objects.filter(pk=pk).select_related("institution", "plan").first()
        )
        if payment is None:
            raise NotFound(error_envelope("PAYMENT_NOT_FOUND", "Payment transaction not found."))
        extend_days_raw = request.data.get("extend_days")
        extend_days = None
        if extend_days_raw not in (None, ""):
            try:
                extend_days = int(extend_days_raw)
            except (TypeError, ValueError) as exc:
                raise DRFValidationError({"extend_days": "Must be a positive integer."}) from exc
            if extend_days < 1 or extend_days > 3650:
                raise DRFValidationError({"extend_days": "Must be between 1 and 3650 days."})

        updated = SubscriptionService.mark_payment_paid(
            payment=payment,
            extend_days=extend_days,
            **_audit_context(request),
        )
        return Response(PaymentTransactionSerializer(updated).data, status=status.HTTP_200_OK)


class PlatformUsersView(PlatformOwnerView):
    """Search and manage platform user accounts across institutions."""

    def get(self, request, *args, **kwargs):
        from apps.users.models import User

        queryset = User.objects.prefetch_related("memberships__institution").order_by("-created_at")
        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(phone_number__icontains=search) | Q(name__icontains=search)
            )
        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())
        staff_filter = request.query_params.get("is_staff")
        if staff_filter is not None and staff_filter != "":
            flag = staff_filter.lower() in ("true", "1")
            queryset = queryset.filter(Q(is_staff=flag) | Q(is_superuser=flag))

        total = queryset.count()
        limit, offset = _parse_pagination(request)
        page = queryset[offset : offset + limit]

        results = [
            {
                "id": u.id,
                "phone_number": u.phone_number,
                "name": u.name,
                "status": u.status,
                "is_active": u.is_active,
                "is_staff": u.is_staff,
                "is_superuser": u.is_superuser,
                "created_at": u.created_at.isoformat(),
                "last_login": u.last_login.isoformat() if u.last_login else None,
                "memberships": [
                    {
                        "institution_id": m.institution_id,
                        "institution_name": m.institution.name if m.institution_id else "",
                        "role": m.role,
                        "status": m.status,
                    }
                    for m in u.memberships.all()
                ],
            }
            for u in page
        ]
        return Response({"count": total, "results": results}, status=status.HTTP_200_OK)


class PlatformUserDetailView(PlatformOwnerView):
    """Update status/staff/PIN or safely force-delete a user from the platform."""

    def patch(self, request, user_id, *args, **kwargs):
        from apps.common.audit.services import record_audit_event
        from apps.users.models import User, UserStatus
        from apps.users.validators import validate_pin_strength

        target = User.objects.filter(pk=user_id).first()
        if target is None:
            raise NotFound(error_envelope("USER_NOT_FOUND", "User not found."))

        update_fields = []
        if "is_active" in request.data:
            new_active = bool(request.data["is_active"])
            if target.id == request.user.id and not new_active:
                raise DRFValidationError({"is_active": "You cannot deactivate your own account."})
            target.is_active = new_active
            target.status = UserStatus.ACTIVE if new_active else UserStatus.SUSPENDED
            update_fields.extend(["is_active", "status"])

        if "status" in request.data and "is_active" not in request.data:
            new_status = str(request.data["status"]).upper()
            if new_status not in UserStatus.values:
                raise DRFValidationError({"status": "Invalid user status."})
            target.status = new_status
            target.is_active = new_status == UserStatus.ACTIVE
            update_fields.extend(["status", "is_active"])

        if "is_staff" in request.data:
            if not getattr(request.user, "is_superuser", False):
                raise DRFValidationError({"is_staff": "Only superusers may change staff flags."})
            new_staff = bool(request.data["is_staff"])
            if target.id == request.user.id and not new_staff:
                raise DRFValidationError({"is_staff": "You cannot remove your own staff flag."})
            target.is_staff = new_staff
            update_fields.append("is_staff")

        new_pin = request.data.get("new_pin")
        if new_pin:
            try:
                validate_pin_strength(str(new_pin))
            except DjangoValidationError as exc:
                raise DRFValidationError({"new_pin": exc.messages}) from exc
            target.set_pin(str(new_pin))
            update_fields.append("password")

        if update_fields:
            target.save(update_fields=list(dict.fromkeys([*update_fields, "updated_at"])))
            record_audit_event(
                action_code="platform.user.updated",
                entity_type="user",
                entity_id=str(target.id),
                institution=None,
                after_data={
                    "status": target.status,
                    "is_active": target.is_active,
                    "is_staff": target.is_staff,
                    "pin_reset": bool(new_pin),
                },
                **_audit_context(request),
            )

        return Response(
            {
                "id": target.id,
                "phone_number": target.phone_number,
                "name": target.name,
                "status": target.status,
                "is_active": target.is_active,
                "is_staff": target.is_staff,
                "is_superuser": target.is_superuser,
            },
            status=status.HTTP_200_OK,
        )

    def delete(self, request, user_id, *args, **kwargs):
        from apps.common.audit.services import record_audit_event
        from apps.users.deletion import force_delete_user_records
        from apps.users.models import User

        target = User.objects.filter(pk=user_id).first()
        if target is None:
            raise NotFound(error_envelope("USER_NOT_FOUND", "User not found."))
        if target.id == request.user.id:
            raise DRFValidationError(
                {"detail": "You cannot delete your currently logged-in account."}
            )

        deleted_phone = target.phone_number
        deleted_name = target.name
        force_delete_user_records([target.id])
        record_audit_event(
            action_code="platform.user.force_deleted",
            entity_type="user",
            entity_id=str(user_id),
            institution=None,
            before_data={"phone_number": deleted_phone, "name": deleted_name},
            **_audit_context(request),
        )
        return Response({"deleted": True, "id": user_id}, status=status.HTTP_200_OK)


class PlatformAuditLogsView(PlatformOwnerView):
    """Read recent immutable audit events across the platform."""

    def get(self, request, *args, **kwargs):
        from apps.common.audit.models import AuditEvent

        queryset = AuditEvent.all_objects.select_related("institution", "actor_user").order_by(
            "-occurred_at"
        )
        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(action_code__icontains=search)
                | Q(entity_type__icontains=search)
                | Q(actor_label__icontains=search)
                | Q(institution__name__icontains=search)
            )
        total = queryset.count()
        limit, offset = _parse_pagination(request)
        page = queryset[offset : offset + limit]
        results = [
            {
                "id": str(e.id),
                "action_code": e.action_code,
                "entity_type": e.entity_type,
                "entity_id": e.entity_id,
                "institution_name": e.institution.name if e.institution_id else None,
                "actor_label": e.actor_label
                or (e.actor_user.phone_number if e.actor_user_id else "system"),
                "occurred_at": e.occurred_at.isoformat(),
                "ip_address": e.ip_address,
            }
            for e in page
        ]
        return Response({"count": total, "results": results}, status=status.HTTP_200_OK)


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
                effective_to=serializer.validated_data.get("effective_to"),
                duration_days=serializer.validated_data.get("duration_days"),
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
                    duration_days=SubscriptionService.DEFAULT_SUBSCRIPTION_DAYS,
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
                    duration_days=SubscriptionService.DEFAULT_SUBSCRIPTION_DAYS,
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
                duration_days=SubscriptionService.DEFAULT_SUBSCRIPTION_DAYS,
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
