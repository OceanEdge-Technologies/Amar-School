"""Domain services for subscription plans and entitlements (OCE-50 / M5.14).

Derived from:
- D06 Section 11 (schema and seed values)
- D55-D66 (owner-approved OCE-50 decisions)
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution, InstitutionStatus
from apps.users.models import User

from .constants import (
    ALL_ENTITLEMENT_CODES,
    COUNTED_STUDENT_STATUSES,
    MANDATORY_ENTITLEMENTS,
    PREMIUM_ONLY_ENTITLEMENTS,
    AssignmentStatus,
    PaymentStatus,
    PlanCode,
)
from .exceptions import (
    ActiveAssignmentConflict,
    MandatoryEntitlementError,
    PlanConstraintViolation,
    StudentLimitReached,
    UnknownEntitlementError,
)
from .models import Entitlement, InstitutionPlanAssignment, Plan, PlanEntitlement

UNSET = object()


def _bool_map(plan: Plan) -> dict[str, bool]:
    """Return every catalogue code mapped to its enabled state for a plan."""
    stored = {
        grant.entitlement.code: grant.enabled
        for grant in plan.entitlement_grants.select_related("entitlement")
    }
    return {code: bool(stored.get(code, False)) for code in ALL_ENTITLEMENT_CODES}


def _plan_payload(plan: Plan) -> dict[str, Any]:
    return {
        "code": plan.code,
        "name": plan.name,
        "institution_type": plan.institution_type,
        "price_amount": str(plan.price_amount),
        "currency_code": plan.currency_code,
        "student_limit": plan.student_limit,
        "unlimited_students": plan.unlimited_students,
        "storage_limit_bytes": plan.storage_limit_bytes,
        "unlimited_storage": plan.unlimited_storage,
        "is_active": plan.is_active,
        "entitlements": _bool_map(plan),
    }


def _validate_entitlement_input(
    plan_code: str, base: dict[str, bool], provided: dict[str, bool]
) -> dict[str, bool]:
    """Validate D66 constraints and return the complete final entitlement map."""
    unknown = sorted(set(provided) - set(ALL_ENTITLEMENT_CODES))
    if unknown:
        raise UnknownEntitlementError(unknown)

    final = dict(base)
    final.update({code: bool(value) for code, value in provided.items()})

    disabled_mandatory = sorted(
        code for code in MANDATORY_ENTITLEMENTS if not final.get(code, False)
    )
    if disabled_mandatory:
        raise MandatoryEntitlementError(disabled_mandatory)

    if plan_code != PlanCode.PREMIUM:
        premium_only_enabled = sorted(
            code for code in PREMIUM_ONLY_ENTITLEMENTS if final.get(code, False)
        )
        if premium_only_enabled:
            raise PlanConstraintViolation(
                "Premium-only entitlements cannot be enabled on this plan.",
                {"entitlements": premium_only_enabled, "plan": plan_code},
            )

    return final


def _sync_entitlements(plan: Plan, final: dict[str, bool]) -> list[tuple[str, bool, bool]]:
    """Persist entitlement flags; return ``(code, before, after)`` for changed rows."""
    catalogue = {
        entitlement.code: entitlement
        for entitlement in Entitlement.objects.filter(code__in=ALL_ENTITLEMENT_CODES)
    }
    changed: list[tuple[str, bool, bool]] = []

    for code in ALL_ENTITLEMENT_CODES:
        entitlement = catalogue.get(code)
        if entitlement is None:
            raise UnknownEntitlementError([code])
        grant, _created = PlanEntitlement.objects.get_or_create(
            plan=plan,
            entitlement=entitlement,
            defaults={"enabled": final[code]},
        )
        if grant.enabled != final[code]:
            changed.append((code, grant.enabled, final[code]))
            grant.enabled = final[code]
            grant.save(update_fields=["enabled", "updated_at"])

    return changed


class SubscriptionService:
    """Plan catalogue, entitlement configuration, assignments and student limits."""

    # ------------------------------------------------------------------
    # Plans
    # ------------------------------------------------------------------

    @classmethod
    @transaction.atomic
    def create_plan(
        cls,
        *,
        code: str,
        name: str,
        institution_type: str,
        price_amount: Decimal | str,
        student_limit: int | None = None,
        unlimited_students: bool = False,
        storage_limit_bytes: int | None = None,
        unlimited_storage: bool = False,
        is_active: bool = True,
        entitlements: dict[str, bool] | None = None,
        actor_user: User | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> Plan:
        clean_code = (code or "").strip().upper()
        if not clean_code:
            raise ValidationError({"code": _("Plan code is required.")})
        if Plan.objects.filter(code__iexact=clean_code).exists():
            raise ValidationError({"code": _("A plan with this code already exists.")})

        plan = Plan(
            code=clean_code,
            name=(name or "").strip(),
            institution_type=institution_type,
            price_amount=Decimal(str(price_amount)),
            student_limit=student_limit,
            unlimited_students=unlimited_students,
            storage_limit_bytes=storage_limit_bytes,
            unlimited_storage=unlimited_storage,
            is_active=is_active,
        )
        plan.full_clean()

        base = {code: code in MANDATORY_ENTITLEMENTS for code in ALL_ENTITLEMENT_CODES}
        final = _validate_entitlement_input(plan.code, base, dict(entitlements or {}))
        plan.save()

        _sync_entitlements(plan, final)

        record_audit_event(
            action_code="subscription.plan.created",
            entity_type="subscription_plan",
            entity_id=str(plan.id),
            institution=None,
            actor_user=actor_user,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_plan_payload(plan),
        )
        return plan

    @classmethod
    @transaction.atomic
    def update_plan(
        cls,
        plan: Plan,
        *,
        name: str | None = None,
        price_amount: Decimal | str | None = None,
        institution_type: str | None = None,
        student_limit: int | None | object = UNSET,
        unlimited_students: bool | None = None,
        storage_limit_bytes: int | None | object = UNSET,
        unlimited_storage: bool | None = None,
        is_active: bool | None = None,
        entitlements: dict[str, bool] | None = None,
        actor_user: User | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> Plan:
        before = _plan_payload(plan)

        if name is not None:
            plan.name = name.strip()
        if price_amount is not None:
            plan.price_amount = Decimal(str(price_amount))
        if institution_type is not None:
            plan.institution_type = institution_type
        if student_limit is not UNSET:
            plan.student_limit = student_limit
        if unlimited_students is not None:
            plan.unlimited_students = unlimited_students
        if storage_limit_bytes is not UNSET:
            plan.storage_limit_bytes = storage_limit_bytes
        if unlimited_storage is not None:
            plan.unlimited_storage = unlimited_storage
        if is_active is not None:
            if not is_active and plan.assignments.filter(status=AssignmentStatus.ACTIVE).exists():
                raise PlanConstraintViolation(
                    "A plan with active institution assignments cannot be deactivated.",
                    {"plan": plan.code},
                )
            plan.is_active = is_active

        plan.full_clean()
        plan.save()

        if entitlements is not None:
            final = _validate_entitlement_input(plan.code, _bool_map(plan), dict(entitlements))
            for code, allowed_before, allowed_after in _sync_entitlements(plan, final):
                record_audit_event(
                    action_code="subscription.entitlement.updated",
                    entity_type="plan_entitlement",
                    entity_id=str(plan.id),
                    institution=None,
                    actor_user=actor_user,
                    request_id=request_id,
                    ip_address=ip_address,
                    before_data={"plan": plan.code, "entitlement": code, "enabled": allowed_before},
                    after_data={"plan": plan.code, "entitlement": code, "enabled": allowed_after},
                )

        after = _plan_payload(plan)
        plan_fields_changed = any(
            before[field] != after[field] for field in before if field != "entitlements"
        )
        if plan_fields_changed:
            record_audit_event(
                action_code="subscription.plan.updated",
                entity_type="subscription_plan",
                entity_id=str(plan.id),
                institution=None,
                actor_user=actor_user,
                request_id=request_id,
                ip_address=ip_address,
                before_data=before,
                after_data=after,
            )
        return plan

    @classmethod
    def set_entitlements(
        cls,
        plan: Plan,
        entitlements: dict[str, bool],
        *,
        actor_user: User | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> Plan:
        """Replace entitlement flags while enforcing D66."""
        return cls.update_plan(
            plan,
            entitlements=entitlements,
            actor_user=actor_user,
            request_id=request_id,
            ip_address=ip_address,
        )

    # ------------------------------------------------------------------
    # Assignments
    # ------------------------------------------------------------------

    @classmethod
    def get_active_assignment(
        cls, institution: Institution | None
    ) -> InstitutionPlanAssignment | None:
        if not institution or not getattr(institution, "id", None):
            return None
        return (
            InstitutionPlanAssignment.objects.filter(
                institution_id=institution.id,
                status=AssignmentStatus.ACTIVE,
            )
            .select_related("plan")
            .first()
        )

    DEFAULT_SUBSCRIPTION_DAYS = 30

    @classmethod
    @transaction.atomic
    def assign_plan(
        cls,
        *,
        institution: Institution,
        plan: Plan,
        actor_user: User | None = None,
        note: str = "",
        effective_to: datetime | None = None,
        duration_days: int | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> InstitutionPlanAssignment:
        # Serialise all assignments for this institution.
        Institution.objects.select_for_update().get(pk=institution.pk)

        if not plan.is_active:
            raise PlanConstraintViolation("Inactive plans cannot be assigned.", {"plan": plan.code})
        if plan.institution_type != institution.institution_type:
            raise ValidationError(
                {"plan": _("Plan institution type does not match the institution.")}
            )

        now = timezone.now()
        resolved_effective_to = effective_to
        if resolved_effective_to is None and duration_days is not None:
            resolved_effective_to = now + timedelta(days=duration_days)

        previous = (
            InstitutionPlanAssignment.objects.select_for_update()
            .filter(institution=institution, status=AssignmentStatus.ACTIVE)
            .first()
        )
        previous_plan_code = previous.plan.code if previous is not None else None
        if previous is not None:
            previous.status = AssignmentStatus.SUPERSEDED
            previous.effective_to = now
            previous.save(update_fields=["status", "effective_to", "updated_at"])

        try:
            assignment = InstitutionPlanAssignment.objects.create(
                institution=institution,
                plan=plan,
                assigned_by_owner=actor_user,
                effective_from=now,
                effective_to=resolved_effective_to,
                status=AssignmentStatus.ACTIVE,
                assignment_note=note or "",
            )
        except IntegrityError as exc:  # pragma: no cover - defensive race guard
            raise ActiveAssignmentConflict() from exc

        if previous is not None:
            record_audit_event(
                action_code="subscription.assignment.superseded",
                entity_type="institution_plan_assignment",
                entity_id=str(previous.id),
                institution=institution,
                actor_user=actor_user,
                request_id=request_id,
                ip_address=ip_address,
                before_data={"plan": previous_plan_code, "status": AssignmentStatus.ACTIVE},
                after_data={"status": AssignmentStatus.SUPERSEDED, "next_plan": plan.code},
            )

        record_audit_event(
            action_code="subscription.assignment.created",
            entity_type="institution_plan_assignment",
            entity_id=str(assignment.id),
            institution=institution,
            actor_user=actor_user,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "plan": plan.code,
                "effective_from": assignment.effective_from.isoformat(),
                "effective_to": assignment.effective_to.isoformat()
                if assignment.effective_to
                else None,
                "note": assignment.assignment_note,
            },
        )

        from apps.users.permissions import invalidate_subscription_cache

        invalidate_subscription_cache(institution)
        return assignment

    @classmethod
    @transaction.atomic
    def renew_or_extend(
        cls,
        *,
        institution: Institution,
        duration_days: int | None = None,
        effective_to: datetime | None = None,
        plan: Plan | None = None,
        record_payment: bool = False,
        payment_amount: Decimal | None = None,
        payment_method: str = "MANUAL",
        note: str = "",
        reactivate_institution: bool = True,
        actor_user: User | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> tuple[InstitutionPlanAssignment, Any | None]:
        """Renew or extend an institution's active subscription and optionally record income."""
        from .models import PaymentTransaction

        locked_institution = Institution.objects.select_for_update().get(pk=institution.pk)
        now = timezone.now()
        current = (
            InstitutionPlanAssignment.objects.select_for_update()
            .filter(institution=locked_institution, status=AssignmentStatus.ACTIVE)
            .select_related("plan")
            .first()
        )

        if effective_to is None and duration_days is None:
            duration_days = cls.DEFAULT_SUBSCRIPTION_DAYS

        target_plan = plan or (current.plan if current else None)
        if target_plan is None:
            raise ValidationError(
                {"plan_id": _("Select a pricing plan for this institution first.")}
            )
        if not target_plan.is_active:
            raise PlanConstraintViolation(
                "Inactive plans cannot be assigned.", {"plan": target_plan.code}
            )
        if target_plan.institution_type != locked_institution.institution_type:
            raise ValidationError(
                {"plan_id": _("Selected plan institution type does not match this institution.")}
            )

        if effective_to is not None:
            target_expiry = effective_to
        elif (
            current is not None and current.effective_to is not None and current.effective_to > now
        ):
            target_expiry = current.effective_to + timedelta(days=duration_days or 0)
        else:
            target_expiry = now + timedelta(days=duration_days or cls.DEFAULT_SUBSCRIPTION_DAYS)

        if current is not None and (plan is None or plan.id == current.plan_id):
            before_expiry = current.effective_to.isoformat() if current.effective_to else None
            current.effective_to = target_expiry
            if note:
                current.assignment_note = note
            current.assigned_by_owner = actor_user or current.assigned_by_owner
            current.save(
                update_fields=["effective_to", "assignment_note", "assigned_by_owner", "updated_at"]
            )
            assignment = current
            record_audit_event(
                action_code="subscription.assignment.renewed",
                entity_type="institution_plan_assignment",
                entity_id=str(assignment.id),
                institution=locked_institution,
                actor_user=actor_user,
                request_id=request_id,
                ip_address=ip_address,
                before_data={"effective_to": before_expiry, "plan": assignment.plan.code},
                after_data={
                    "effective_to": assignment.effective_to.isoformat(),
                    "plan": assignment.plan.code,
                    "note": assignment.assignment_note,
                },
            )
        else:
            assignment = cls.assign_plan(
                institution=locked_institution,
                plan=target_plan,
                actor_user=actor_user,
                note=note or f"Renewed ({target_plan.code})",
                effective_to=target_expiry,
                request_id=request_id,
                ip_address=ip_address,
            )

        if reactivate_institution and locked_institution.status != InstitutionStatus.ACTIVE:
            prev_status = locked_institution.status
            locked_institution.status = InstitutionStatus.ACTIVE
            locked_institution.save(update_fields=["status", "updated_at"])
            record_audit_event(
                action_code="institution.status.activated",
                entity_type="institution",
                entity_id=str(locked_institution.id),
                institution=locked_institution,
                actor_user=actor_user,
                request_id=request_id,
                ip_address=ip_address,
                before_data={"status": prev_status},
                after_data={"status": InstitutionStatus.ACTIVE},
            )

        txn = None
        if record_payment:
            amount = payment_amount if payment_amount is not None else target_plan.price_amount
            reference = (
                f"REN-{locked_institution.id}-{int(now.timestamp() * 1000)}"
                f"-{secrets.randbelow(1000):03d}"
            )
            txn = PaymentTransaction.objects.create(
                institution=locked_institution,
                plan=target_plan,
                provider=(payment_method or "manual").strip().lower()[:40],
                provider_reference=reference,
                amount=amount,
                currency_code=target_plan.currency_code,
                status=PaymentStatus.PAID,
                created_by=actor_user,
                paid_at=now,
                callback_payload={
                    "manual_renewal": True,
                    "method": payment_method,
                    "note": note,
                    "effective_to": assignment.effective_to.isoformat()
                    if assignment.effective_to
                    else None,
                },
            )
            record_audit_event(
                action_code="subscription.payment.recorded",
                entity_type="payment_transaction",
                entity_id=str(txn.id),
                institution=locked_institution,
                actor_user=actor_user,
                request_id=request_id,
                ip_address=ip_address,
                after_data={
                    "reference": txn.provider_reference,
                    "amount": str(txn.amount),
                    "provider": txn.provider,
                    "status": txn.status,
                },
            )

        from apps.users.permissions import invalidate_subscription_cache

        invalidate_subscription_cache(locked_institution)
        return assignment, txn

    @classmethod
    @transaction.atomic
    def update_subscription_expiry(
        cls,
        *,
        institution: Institution,
        effective_to: datetime | None,
        note: str = "",
        actor_user: User | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> InstitutionPlanAssignment:
        """Directly set or clear (lifetime) the active subscription expiry timestamp."""
        assignment = (
            InstitutionPlanAssignment.objects.select_for_update()
            .filter(institution=institution, status=AssignmentStatus.ACTIVE)
            .select_related("plan")
            .first()
        )
        if assignment is None:
            raise ValidationError(
                {"institution": _("This institution has no active plan assignment.")}
            )
        before_expiry = assignment.effective_to.isoformat() if assignment.effective_to else None
        assignment.effective_to = effective_to
        if note:
            assignment.assignment_note = note
        assignment.save(update_fields=["effective_to", "assignment_note", "updated_at"])

        record_audit_event(
            action_code="subscription.assignment.expiry_updated",
            entity_type="institution_plan_assignment",
            entity_id=str(assignment.id),
            institution=institution,
            actor_user=actor_user,
            request_id=request_id,
            ip_address=ip_address,
            before_data={"effective_to": before_expiry},
            after_data={
                "effective_to": assignment.effective_to.isoformat()
                if assignment.effective_to
                else None,
                "note": assignment.assignment_note,
            },
        )
        from apps.users.permissions import invalidate_subscription_cache

        invalidate_subscription_cache(institution)
        return assignment

    @classmethod
    @transaction.atomic
    def record_manual_payment(
        cls,
        *,
        institution: Institution,
        plan: Plan,
        amount: Decimal,
        provider: str = "manual",
        mark_paid: bool = True,
        note: str = "",
        actor_user: User | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ):
        """Record a manual payment transaction (e.g. bKash/Bank/Cash) from the owner panel."""
        from .models import PaymentTransaction

        now = timezone.now()
        reference = (
            f"MAN-{institution.id}-{int(now.timestamp() * 1000)}-{secrets.randbelow(1000):03d}"
        )
        txn = PaymentTransaction.objects.create(
            institution=institution,
            plan=plan,
            provider=(provider or "manual").strip().lower()[:40],
            provider_reference=reference,
            amount=amount,
            currency_code=plan.currency_code,
            status=PaymentStatus.PAID if mark_paid else PaymentStatus.PENDING,
            created_by=actor_user,
            paid_at=now if mark_paid else None,
            callback_payload={"manual": True, "note": note},
        )
        record_audit_event(
            action_code="subscription.payment.recorded",
            entity_type="payment_transaction",
            entity_id=str(txn.id),
            institution=institution,
            actor_user=actor_user,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "reference": txn.provider_reference,
                "amount": str(txn.amount),
                "status": txn.status,
            },
        )
        return txn

    @classmethod
    @transaction.atomic
    def mark_payment_paid(
        cls,
        *,
        payment,
        extend_days: int | None = None,
        actor_user: User | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ):
        """Mark a pending PaymentTransaction as PAID and optionally activate/extend plan."""
        now = timezone.now()
        if payment.status != PaymentStatus.PAID:
            payment.status = PaymentStatus.PAID
            payment.paid_at = now
            payload = dict(payment.callback_payload or {})
            payload["marked_paid_by_owner"] = True
            payment.callback_payload = payload
            payment.save(update_fields=["status", "paid_at", "callback_payload", "updated_at"])

            record_audit_event(
                action_code="subscription.payment.marked_paid",
                entity_type="payment_transaction",
                entity_id=str(payment.id),
                institution=payment.institution,
                actor_user=actor_user,
                request_id=request_id,
                ip_address=ip_address,
                after_data={"reference": payment.provider_reference, "amount": str(payment.amount)},
            )

        if payment.institution.status == InstitutionStatus.PENDING:
            payment.institution.status = InstitutionStatus.ACTIVE
            payment.institution.save(update_fields=["status", "updated_at"])

        if extend_days:
            cls.renew_or_extend(
                institution=payment.institution,
                duration_days=extend_days,
                plan=payment.plan,
                record_payment=False,
                note=f"Confirmed payment {payment.provider_reference}",
                actor_user=actor_user,
                request_id=request_id,
                ip_address=ip_address,
            )

        return payment

    # ------------------------------------------------------------------
    # Entitlement resolution support
    # ------------------------------------------------------------------

    @classmethod
    def entitlement_map(cls, plan: Plan) -> dict[str, bool]:
        return _bool_map(plan)

    @classmethod
    def entitlement_codes(cls, plan: Plan) -> set[str]:
        enabled = {code for code, allowed in _bool_map(plan).items() if allowed}
        return enabled | set(MANDATORY_ENTITLEMENTS)

    # ------------------------------------------------------------------
    # Student limits
    # ------------------------------------------------------------------

    @classmethod
    def student_limit_state(cls, institution: Institution | None) -> dict[str, Any]:
        assignment = cls.get_active_assignment(institution)
        if assignment is None:
            return {"limit": None, "unlimited": False, "configured": False, "plan": None}
        plan = assignment.plan
        return {
            "limit": plan.student_limit,
            "unlimited": plan.unlimited_students,
            "configured": plan.student_limit is not None,
            "plan": plan.code,
        }

    @classmethod
    def count_students(cls, institution: Institution | None) -> int:
        if not institution or not getattr(institution, "id", None):
            return 0
        from apps.students.models import StudentProfile

        return StudentProfile.all_objects.filter(
            institution_id=institution.id,
            is_archived=False,
            status__in=COUNTED_STUDENT_STATUSES,
        ).count()

    @classmethod
    def check_student_limit(cls, institution: Institution | None) -> None:
        """Raise ``StudentLimitReached`` when a hard cap would be exceeded (D56/D57).

        Locks the active assignment row inside the caller's transaction so
        concurrent creations for the same institution are serialised (D64/D57).
        """
        if not institution or not getattr(institution, "id", None):
            return

        assignment = (
            InstitutionPlanAssignment.objects.select_for_update()
            .filter(institution_id=institution.id, status=AssignmentStatus.ACTIVE)
            .select_related("plan")
            .first()
        )
        if assignment is None:
            return

        plan = assignment.plan
        if plan.unlimited_students or plan.student_limit is None:
            return

        current_count = cls.count_students(institution)
        if current_count >= plan.student_limit:
            raise StudentLimitReached(
                limit=plan.student_limit,
                current_count=current_count,
                plan=plan.code,
            )

    # ------------------------------------------------------------------
    # Read snapshot
    # ------------------------------------------------------------------

    @classmethod
    def snapshot(cls, institution: Institution) -> dict[str, Any]:
        from apps.common.storage.quota import storage_snapshot

        assignment = cls.get_active_assignment(institution)
        if assignment is None:
            return {
                "institution_id": institution.id,
                "plan": None,
                "entitlements": {
                    code: code in MANDATORY_ENTITLEMENTS for code in ALL_ENTITLEMENT_CODES
                },
                "usage": {"student_count": cls.count_students(institution), "student_limit": None},
                "storage": storage_snapshot(institution),
                "assignment": None,
            }

        plan = assignment.plan
        return {
            "institution_id": institution.id,
            "plan": {
                "code": plan.code,
                "name": plan.name,
                "price_amount": str(plan.price_amount),
                "currency_code": plan.currency_code,
                "student_limit": plan.student_limit,
                "unlimited_students": plan.unlimited_students,
                "storage_limit_bytes": plan.storage_limit_bytes,
                "unlimited_storage": plan.unlimited_storage,
            },
            "entitlements": _bool_map(plan),
            "usage": {
                "student_count": cls.count_students(institution),
                "student_limit": plan.student_limit,
                "unlimited_students": plan.unlimited_students,
            },
            "storage": storage_snapshot(institution),
            "assignment": {
                "effective_from": assignment.effective_from.isoformat(),
                "effective_to": assignment.effective_to.isoformat()
                if assignment.effective_to
                else None,
                "status": assignment.status,
            },
        }

    @classmethod
    def resolve_onboarding_plan(
        cls,
        *,
        institution_type: str,
        plan_id: Any | None = None,
        plan_code: str = "",
    ) -> Plan | None:
        """Resolve and validate the pricing plan chosen during school onboarding.

        When active plans are configured for ``institution_type``, selecting one
        is required so an institution cannot be created without a pricing plan.
        """
        has_active_plans = Plan.objects.filter(
            is_active=True, institution_type=institution_type
        ).exists()

        clean_code = (plan_code or "").strip()
        plan: Plan | None = None
        if plan_id:
            plan = Plan.objects.filter(id=plan_id, is_active=True).first()
            if plan is None:
                raise ValidationError({"plan": _("Selected pricing plan is invalid or inactive.")})
        elif clean_code:
            plan = Plan.objects.filter(code__iexact=clean_code, is_active=True).first()
            if plan is None:
                raise ValidationError({"plan": _("Selected pricing plan is invalid or inactive.")})
        elif has_active_plans:
            raise ValidationError(
                {"plan": _("Please select a pricing plan to create your institution.")}
            )
        else:
            return None

        if plan.institution_type != institution_type:
            raise ValidationError(
                {"plan": _("Selected pricing plan does not match the institution type.")}
            )
        return plan

    @classmethod
    def create_pending_payment(
        cls,
        *,
        institution: Institution,
        plan: Plan,
        actor_user: User | None = None,
    ):
        """Create a pending PaymentTransaction for an onboarded institution awaiting payment."""
        from .models import PaymentTransaction

        reference = f"{int(timezone.now().timestamp() * 1000)}{secrets.randbelow(10000):04d}"
        provider = (getattr(settings, "PAYMENT_GATEWAY", "") or "mock").lower()
        return PaymentTransaction.objects.create(
            institution=institution,
            plan=plan,
            provider=provider,
            provider_reference=reference,
            amount=plan.price_amount,
            currency_code=plan.currency_code,
            status=PaymentStatus.PENDING,
            created_by=actor_user,
        )
