"""DRF serializers for subscription plans and entitlements (OCE-50 / M5.14)."""

from __future__ import annotations

from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType

from .models import InstitutionPlanAssignment, Plan


class PlanSerializer(serializers.ModelSerializer):
    """Read serializer for a plan including its entitlement map."""

    entitlements = serializers.SerializerMethodField()
    limit_state = serializers.CharField(read_only=True)

    class Meta:
        model = Plan
        fields = [
            "id",
            "code",
            "name",
            "institution_type",
            "price_amount",
            "currency_code",
            "student_limit",
            "unlimited_students",
            "storage_limit_bytes",
            "unlimited_storage",
            "limit_state",
            "is_active",
            "entitlements",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_entitlements(self, obj: Plan) -> dict[str, bool]:
        from .services import SubscriptionService

        return SubscriptionService.entitlement_map(obj)


class PlanWriteSerializer(serializers.Serializer):
    """Write serializer for creating or updating a plan."""

    code = serializers.SlugField(max_length=60, required=False)
    name = serializers.CharField(max_length=120, required=False)
    institution_type = serializers.ChoiceField(
        choices=InstitutionType.choices,
        required=False,
    )
    price_amount = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    student_limit = serializers.IntegerField(min_value=0, allow_null=True, required=False)
    unlimited_students = serializers.BooleanField(required=False)
    storage_limit_bytes = serializers.IntegerField(min_value=0, allow_null=True, required=False)
    unlimited_storage = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)
    entitlements = serializers.DictField(child=serializers.BooleanField(), required=False)

    def validate_code(self, value: str) -> str:
        return value.strip().upper()

    def validate_student_limit(self, value: int | None) -> int | None:
        if value is not None and value < 0:
            raise serializers.ValidationError("Student limit cannot be negative.")
        return value


class PlanEntitlementsSerializer(serializers.Serializer):
    """Payload for replacing a plan's entitlement flags."""

    entitlements = serializers.DictField(child=serializers.BooleanField())


class InstitutionPlanAssignmentSerializer(serializers.ModelSerializer):
    plan = PlanSerializer(read_only=True)

    class Meta:
        model = InstitutionPlanAssignment
        fields = [
            "id",
            "plan",
            "effective_from",
            "effective_to",
            "status",
            "assignment_note",
            "assigned_by_owner",
            "created_at",
        ]
        read_only_fields = fields


class AssignPlanSerializer(serializers.Serializer):
    plan_id = serializers.UUIDField()
    note = serializers.CharField(required=False, allow_blank=True, default="")
    effective_to = serializers.DateTimeField(required=False, allow_null=True)
    duration_days = serializers.IntegerField(min_value=1, max_value=3650, required=False)


class RenewSubscriptionSerializer(serializers.Serializer):
    plan_id = serializers.UUIDField(required=False, allow_null=True)
    duration_days = serializers.IntegerField(min_value=1, max_value=3650, required=False)
    effective_to = serializers.DateTimeField(required=False, allow_null=True)
    record_payment = serializers.BooleanField(default=True)
    payment_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    payment_method = serializers.CharField(
        max_length=40, required=False, allow_blank=True, default="MANUAL"
    )
    note = serializers.CharField(required=False, allow_blank=True, default="")
    reactivate_institution = serializers.BooleanField(default=True)


class InstitutionControlSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=InstitutionStatus.choices, required=False)
    name = serializers.CharField(max_length=255, required=False)
    contact_phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    contact_email = serializers.EmailField(required=False, allow_blank=True)
    effective_to = serializers.DateTimeField(required=False, allow_null=True)
    clear_expiry = serializers.BooleanField(required=False, default=False)
    note = serializers.CharField(required=False, allow_blank=True, default="")


class ManualPaymentSerializer(serializers.Serializer):
    institution_id = serializers.IntegerField(min_value=1)
    plan_id = serializers.UUIDField(required=False, allow_null=True)
    amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    provider = serializers.CharField(
        max_length=40, required=False, allow_blank=True, default="manual"
    )
    mark_paid = serializers.BooleanField(default=True)
    extend_days = serializers.IntegerField(min_value=1, max_value=3650, required=False)
    note = serializers.CharField(required=False, allow_blank=True, default="")


class InstitutionPlanSummarySerializer(serializers.ModelSerializer):
    """Owner-facing institution row with its current plan assignment & expiry."""

    current_plan = serializers.SerializerMethodField()
    plan_status = serializers.SerializerMethodField()
    effective_from = serializers.SerializerMethodField()
    effective_to = serializers.SerializerMethodField()
    days_remaining = serializers.SerializerMethodField()
    expiry_state = serializers.SerializerMethodField()
    student_count = serializers.SerializerMethodField()
    teacher_count = serializers.SerializerMethodField()
    total_paid = serializers.SerializerMethodField()
    last_paid_at = serializers.SerializerMethodField()

    class Meta:
        model = Institution
        fields = [
            "id",
            "name",
            "code",
            "institution_type",
            "status",
            "contact_phone",
            "contact_email",
            "created_at",
            "current_plan",
            "plan_status",
            "effective_from",
            "effective_to",
            "days_remaining",
            "expiry_state",
            "student_count",
            "teacher_count",
            "total_paid",
            "last_paid_at",
        ]
        read_only_fields = fields

    def _assignment(self, obj: Institution):
        assignments = getattr(obj, "active_plan_assignment", None)
        if isinstance(assignments, list):
            return assignments[0] if assignments else None
        return assignments

    def get_current_plan(self, obj: Institution):
        assignment = self._assignment(obj)
        if assignment is None:
            return None
        return {
            "id": str(assignment.plan.id),
            "code": assignment.plan.code,
            "name": assignment.plan.name,
            "price_amount": str(assignment.plan.price_amount),
            "currency_code": assignment.plan.currency_code,
            "student_limit": assignment.plan.student_limit,
            "unlimited_students": assignment.plan.unlimited_students,
            "storage_limit_bytes": assignment.plan.storage_limit_bytes,
            "unlimited_storage": assignment.plan.unlimited_storage,
        }

    def get_plan_status(self, obj: Institution):
        assignment = self._assignment(obj)
        return assignment.status if assignment else None

    def get_effective_from(self, obj: Institution):
        assignment = self._assignment(obj)
        return assignment.effective_from if assignment else None

    def get_effective_to(self, obj: Institution):
        assignment = self._assignment(obj)
        return assignment.effective_to if assignment else None

    def get_days_remaining(self, obj: Institution) -> int | None:
        assignment = self._assignment(obj)
        if assignment is None or assignment.effective_to is None:
            return None
        delta = assignment.effective_to - timezone.now()
        return delta.days if delta.total_seconds() >= 0 else delta.days

    def get_expiry_state(self, obj: Institution) -> str:
        assignment = self._assignment(obj)
        if assignment is None:
            return "NO_PLAN"
        if assignment.effective_to is None:
            return "LIFETIME"
        now = timezone.now()
        if assignment.effective_to <= now:
            return "EXPIRED"
        days_left = (assignment.effective_to - now).days
        if days_left <= 7:
            return "EXPIRING_SOON"
        return "ACTIVE"

    def get_student_count(self, obj: Institution) -> int:
        annotated = getattr(obj, "annotated_student_count", None)
        if annotated is not None:
            return int(annotated)
        from .services import SubscriptionService

        return SubscriptionService.count_students(obj)

    def get_teacher_count(self, obj: Institution) -> int:
        annotated = getattr(obj, "annotated_teacher_count", None)
        if annotated is not None:
            return int(annotated)
        from apps.users.models import InstitutionMembership, MembershipStatus, UserRole

        return InstitutionMembership.all_objects.filter(
            institution=obj,
            status=MembershipStatus.ACTIVE,
            role__in=[UserRole.TEACHER, UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR],
        ).count()

    def get_total_paid(self, obj: Institution) -> str:
        annotated = getattr(obj, "annotated_total_paid", None)
        if annotated is not None:
            return f"{annotated:.2f}"
        from django.db.models import Sum

        from .constants import PaymentStatus
        from .models import PaymentTransaction

        total = (
            PaymentTransaction.objects.filter(institution=obj, status=PaymentStatus.PAID).aggregate(
                total=Sum("amount")
            )["total"]
            or 0
        )
        return f"{total:.2f}"

    def get_last_paid_at(self, obj: Institution):
        annotated = getattr(obj, "annotated_last_paid_at", None)
        if annotated is not None or hasattr(obj, "annotated_last_paid_at"):
            return annotated
        from .constants import PaymentStatus
        from .models import PaymentTransaction

        return (
            PaymentTransaction.objects.filter(institution=obj, status=PaymentStatus.PAID)
            .order_by("-paid_at")
            .values_list("paid_at", flat=True)
            .first()
        )


class EntitlementSnapshotSerializer(serializers.Serializer):
    """Response shape for ``GET /subscriptions/entitlements/`` (D61)."""

    institution_id = serializers.IntegerField()
    plan = serializers.DictField(allow_null=True)
    entitlements = serializers.DictField(child=serializers.BooleanField())
    usage = serializers.DictField()
    storage = serializers.DictField()
    assignment = serializers.DictField(allow_null=True)


__all__ = [
    "AssignPlanSerializer",
    "EntitlementSnapshotSerializer",
    "InstitutionPlanAssignmentSerializer",
    "InstitutionPlanSummarySerializer",
    "PlanEntitlementsSerializer",
    "PlanSerializer",
    "PlanWriteSerializer",
]


class PaymentTransactionSerializer(serializers.ModelSerializer):
    plan_code = serializers.CharField(source="plan.code", read_only=True)
    plan_name = serializers.CharField(source="plan.name", read_only=True)
    institution_name = serializers.CharField(source="institution.name", read_only=True)
    institution_code = serializers.CharField(source="institution.code", read_only=True)

    class Meta:
        from .models import PaymentTransaction

        model = PaymentTransaction
        fields = [
            "id",
            "institution",
            "institution_name",
            "institution_code",
            "plan",
            "plan_code",
            "plan_name",
            "provider",
            "provider_reference",
            "amount",
            "currency_code",
            "status",
            "callback_payload",
            "paid_at",
            "created_at",
        ]
        read_only_fields = fields


class AvailablePlanSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import Plan

        model = Plan
        fields = [
            "id",
            "code",
            "name",
            "price_amount",
            "currency_code",
            "student_limit",
            "unlimited_students",
        ]
        read_only_fields = fields
