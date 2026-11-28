"""DRF serializers for subscription plans and entitlements (OCE-50 / M5.14)."""

from __future__ import annotations

from rest_framework import serializers

from apps.institutions.models import Institution, InstitutionType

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


class InstitutionPlanSummarySerializer(serializers.ModelSerializer):
    """Owner-facing institution row with its current plan assignment."""

    current_plan = serializers.SerializerMethodField()
    plan_status = serializers.SerializerMethodField()
    effective_from = serializers.SerializerMethodField()

    class Meta:
        model = Institution
        fields = [
            "id",
            "name",
            "code",
            "institution_type",
            "status",
            "current_plan",
            "plan_status",
            "effective_from",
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
            "code": assignment.plan.code,
            "name": assignment.plan.name,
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

    class Meta:
        from .models import PaymentTransaction

        model = PaymentTransaction
        fields = [
            "id",
            "institution",
            "plan",
            "plan_code",
            "plan_name",
            "provider",
            "provider_reference",
            "amount",
            "currency_code",
            "status",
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
