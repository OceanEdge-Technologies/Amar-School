"""Service tests for OCE-50 plans, entitlements, assignments and limits."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from apps.common.audit.models import AuditEvent
from apps.subscriptions.constants import MANDATORY_ENTITLEMENTS
from apps.subscriptions.exceptions import (
    MandatoryEntitlementError,
    PlanConstraintViolation,
    StudentLimitReached,
    UnknownEntitlementError,
)
from apps.subscriptions.models import Plan
from apps.subscriptions.services import SubscriptionService
from apps.users.models import User, UserStatus


def _audit_events(action_code: str):
    return AuditEvent.all_objects.filter(action_code=action_code)


@pytest.mark.django_db
class TestPlanServices:
    def test_create_plan_defaults_to_mandatory_entitlements(self, entitlement_catalog, owner):
        plan = SubscriptionService.create_plan(
            code="custom",
            name="Custom Plan",
            institution_type="SCHOOL",
            price_amount=Decimal("900.00"),
            student_limit=50,
            actor_user=owner,
        )
        assert plan.code == "CUSTOM"
        entitlements = SubscriptionService.entitlement_map(plan)
        assert {code for code, allowed in entitlements.items() if allowed} == set(
            MANDATORY_ENTITLEMENTS
        )
        assert _audit_events("subscription.plan.created").filter(entity_id=str(plan.id)).exists()

    def test_create_premium_with_premium_only_entitlements(self, entitlement_catalog):
        plan = SubscriptionService.create_plan(
            code="PREMIUM",
            name="School Premium",
            institution_type="SCHOOL",
            price_amount=Decimal("15000.00"),
            unlimited_students=True,
            entitlements={"ai_tools": True, "immediate_absence_sms": True},
        )
        entitlements = SubscriptionService.entitlement_map(plan)
        assert entitlements["ai_tools"] is True
        assert entitlements["immediate_absence_sms"] is True
        assert plan.limit_state == "UNLIMITED"

    def test_disabling_mandatory_entitlement_is_rejected(self, plans):
        with pytest.raises(MandatoryEntitlementError) as exc:
            SubscriptionService.set_entitlements(plans["BASIC"], {"result_sms": False})
        assert exc.value.detail["error"]["code"] == "MANDATORY_ENTITLEMENT"

    def test_enabling_premium_only_on_basic_is_rejected(self, plans):
        with pytest.raises(PlanConstraintViolation):
            SubscriptionService.set_entitlements(plans["BASIC"], {"ai_tools": True})

    def test_disabling_premium_only_on_premium_is_allowed(self, plans):
        plan = SubscriptionService.set_entitlements(plans["PREMIUM"], {"ai_tools": False})
        assert SubscriptionService.entitlement_map(plan)["ai_tools"] is False

    def test_unknown_entitlement_code_is_rejected(self, plans):
        with pytest.raises(UnknownEntitlementError) as exc:
            SubscriptionService.set_entitlements(plans["BASIC"], {"daily_attendance_sms": True})
        assert exc.value.detail["error"]["code"] == "UNKNOWN_ENTITLEMENT"

    def test_entitlement_change_is_audited(self, plans):
        SubscriptionService.set_entitlements(plans["PREMIUM"], {"immediate_absence_sms": False})
        event = _audit_events("subscription.entitlement.updated").filter(
            entity_id=str(plans["PREMIUM"].id)
        )
        assert event.exists()
        payload = event.latest("occurred_at")
        assert payload.before_data["entitlement"] == "immediate_absence_sms"
        assert payload.before_data["enabled"] is True
        assert payload.after_data["enabled"] is False

    def test_update_plan_in_place_and_audit(self, plans, owner):
        updated = SubscriptionService.update_plan(
            plans["BASIC"],
            name="School Basic Updated",
            price_amount=Decimal("2500.00"),
            actor_user=owner,
        )
        assert updated.name == "School Basic Updated"
        assert updated.price_amount == Decimal("2500.00")
        event = _audit_events("subscription.plan.updated").latest("occurred_at")
        assert event.before_data["name"] == "School Basic"
        assert event.after_data["name"] == "School Basic Updated"

    def test_in_use_plan_cannot_be_deactivated(self, plans, institution_school, owner):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner
        )
        with pytest.raises(PlanConstraintViolation):
            SubscriptionService.update_plan(plans["BASIC"], is_active=False)

    def test_clearing_limit_when_switching_to_unlimited(self, plans):
        updated = SubscriptionService.update_plan(
            plans["BASIC"], student_limit=None, unlimited_students=True
        )
        assert updated.limit_state == "UNLIMITED"

    def test_unlimited_plan_cannot_keep_numeric_limit(self, plans):
        with pytest.raises(ValidationError):
            SubscriptionService.update_plan(plans["BASIC"], unlimited_students=True)


@pytest.mark.django_db
class TestAssignmentServices:
    def test_assign_plan_creates_active_assignment(self, plans, institution_school, owner):
        assignment = SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner, note="initial"
        )
        assert assignment.status == "ACTIVE"
        assert assignment.plan == plans["BASIC"]
        assert _audit_events("subscription.assignment.created").exists()

    def test_assign_plan_supersedes_and_preserves_history(self, plans, institution_school, owner):
        first = SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner
        )
        second = SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["PREMIUM"], actor_user=owner
        )

        first.refresh_from_db()
        assert first.status == "SUPERSEDED"
        assert first.effective_to is not None
        assert second.status == "ACTIVE"
        assert institution_school.plan_assignments.count() == 2
        assert _audit_events("subscription.assignment.superseded").exists()

    def test_assign_plan_rejects_institution_type_mismatch(
        self, plans, institution_coaching, owner
    ):
        with pytest.raises(ValidationError):
            SubscriptionService.assign_plan(
                institution=institution_coaching, plan=plans["BASIC"], actor_user=owner
            )

    def test_snapshot_reports_plan_and_usage(self, plans, institution_school, owner):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner
        )
        snapshot = SubscriptionService.snapshot(institution_school)
        assert snapshot["plan"]["code"] == "BASIC"
        assert snapshot["plan"]["student_limit"] == 200
        assert snapshot["usage"]["student_count"] == 0
        assert snapshot["entitlements"]["ai_tools"] is False
        assert snapshot["entitlements"]["result_sms"] is True


@pytest.mark.django_db
class TestStudentLimits:
    def _student(self, institution, student_id: str, status: str = "ACTIVE", archived=False):
        counter = User.objects.count()
        user = User.objects.create_user(
            phone_number=f"+88017{counter:08d}",
            name=f"Student {student_id}",
            status=UserStatus.ACTIVE,
        )
        from apps.students.models import StudentProfile

        return StudentProfile.all_objects.create(
            institution=institution,
            user=user,
            student_id=student_id,
            status=status,
            is_archived=archived,
        )

    def _limited_plan(self, limit: int, code: str = "LIMITED") -> Plan:
        return SubscriptionService.create_plan(
            code=code,
            name=f"Limited {limit}",
            institution_type="SCHOOL",
            price_amount=Decimal("100.00"),
            student_limit=limit,
        )

    def test_count_uses_approved_statuses(self, plans, institution_school, owner):
        for idx, status in enumerate(
            ("ACTIVE", "INACTIVE", "SUSPENDED", "GRADUATED", "WITHDRAWN", "ARCHIVED")
        ):
            self._student(institution_school, f"S{idx}", status=status)
        self._student(institution_school, "S-ARCH", status="ACTIVE", archived=True)

        assert SubscriptionService.count_students(institution_school) == 3

    def test_count_is_tenant_scoped(self, plans, institution_school, institution_other, owner):
        self._student(institution_school, "ISO-1")
        self._student(institution_other, "ISO-2")

        assert SubscriptionService.count_students(institution_school) == 1
        assert SubscriptionService.count_students(institution_other) == 1

    def test_hard_cap_blocks_creation(self, plans, institution_school, owner):
        plan = self._limited_plan(2)
        SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)
        self._student(institution_school, "S1")
        self._student(institution_school, "S2")

        with pytest.raises(StudentLimitReached) as exc:
            SubscriptionService.check_student_limit(institution_school)
        assert exc.value.detail["error"]["details"]["limit"] == 2

    def test_unlimited_and_unset_limits_never_block(
        self, plans, institution_school, institution_coaching, owner
    ):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["PREMIUM"], actor_user=owner
        )
        SubscriptionService.assign_plan(
            institution=institution_coaching,
            plan=plans["COACHING_CENTER"],
            actor_user=owner,
        )
        for idx in range(3):
            self._student(institution_school, f"P{idx}")
            self._student(institution_coaching, f"C{idx}")

        SubscriptionService.check_student_limit(institution_school)
        SubscriptionService.check_student_limit(institution_coaching)

    def test_archive_frees_capacity(self, plans, institution_school, owner):
        plan = self._limited_plan(1)
        SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)
        profile = self._student(institution_school, "S1")
        with pytest.raises(StudentLimitReached):
            SubscriptionService.check_student_limit(institution_school)

        profile.archive(reason="left")
        SubscriptionService.check_student_limit(institution_school)

    def test_downgrade_preserves_records(self, plans, institution_school, owner):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["PREMIUM"], actor_user=owner
        )
        for idx in range(3):
            self._student(institution_school, f"D{idx}")

        plan = self._limited_plan(2, code="DOWNGRADE")
        SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)

        from apps.students.models import StudentProfile

        assert StudentProfile.all_objects.filter(institution=institution_school).count() == 3
        with pytest.raises(StudentLimitReached):
            SubscriptionService.check_student_limit(institution_school)
