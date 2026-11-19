"""Model and seed tests for OCE-50 subscription plans."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.db import IntegrityError

from apps.subscriptions.constants import (
    ALL_ENTITLEMENT_CODES,
    MANDATORY_ENTITLEMENTS,
    PLAN_SEEDS,
    PREMIUM_ONLY_ENTITLEMENTS,
)
from apps.subscriptions.models import InstitutionPlanAssignment, Plan
from apps.subscriptions.services import SubscriptionService


@pytest.mark.django_db
class TestPlanModel:
    def test_limit_states_are_distinct(self, plans):
        assert plans["BASIC"].limit_state == "CAPPED"
        assert plans["BASIC"].student_limit == 200
        assert plans["PREMIUM"].limit_state == "UNLIMITED"
        assert plans["PREMIUM"].student_limit is None
        assert plans["COACHING_CENTER"].limit_state == "UNSET"
        assert plans["COACHING_CENTER"].student_limit is None

    @pytest.mark.django_db(transaction=True)
    def test_unlimited_plan_cannot_store_a_limit(self, plans):
        with pytest.raises(IntegrityError):
            Plan.objects.create(
                code="BROKEN",
                name="Broken",
                institution_type="SCHOOL",
                price_amount=Decimal("1.00"),
                student_limit=10,
                unlimited_students=True,
            )

    @pytest.mark.django_db(transaction=True)
    def test_negative_price_is_rejected(self):
        with pytest.raises(IntegrityError):
            Plan.objects.create(
                code="NEGATIVE",
                name="Negative",
                institution_type="SCHOOL",
                price_amount=Decimal("-1.00"),
            )

    def test_plan_code_is_unique(self, plans):
        with pytest.raises(IntegrityError):
            Plan.objects.create(
                code="BASIC",
                name="Duplicate",
                institution_type="SCHOOL",
                price_amount=Decimal("1.00"),
            )


@pytest.mark.django_db
class TestSeedValues:
    def test_plan_seeds_match_dec_09(self):
        by_code = {spec["code"]: spec for spec in PLAN_SEEDS}
        assert by_code["BASIC"]["price_amount"] == Decimal("2000.00")
        assert by_code["BASIC"]["student_limit"] == 200
        assert by_code["STANDARD"]["price_amount"] == Decimal("5000.00")
        assert by_code["STANDARD"]["student_limit"] == 500
        assert by_code["PREMIUM"]["price_amount"] == Decimal("15000.00")
        assert by_code["PREMIUM"]["unlimited_students"] is True
        assert by_code["COACHING_CENTER"]["price_amount"] == Decimal("1200.00")
        assert by_code["COACHING_CENTER"]["student_limit"] is None
        assert by_code["COACHING_CENTER"]["unlimited_students"] is False

    def test_entitlement_matrix_matches_approved_rules(self):
        by_code = {spec["code"]: spec for spec in PLAN_SEEDS}
        for spec in by_code.values():
            enabled = {code for code, allowed in spec["entitlements"].items() if allowed}
            assert enabled == set(MANDATORY_ENTITLEMENTS) or spec["code"] == "PREMIUM"
            assert set(spec["entitlements"]) == set(ALL_ENTITLEMENT_CODES)

        premium = {code for code, allowed in by_code["PREMIUM"]["entitlements"].items() if allowed}
        assert premium - set(MANDATORY_ENTITLEMENTS) == set(PREMIUM_ONLY_ENTITLEMENTS)
        for code in ("BASIC", "STANDARD", "COACHING_CENTER"):
            enabled = {c for c, allowed in by_code[code]["entitlements"].items() if allowed}
            assert enabled.isdisjoint(PREMIUM_ONLY_ENTITLEMENTS)


@pytest.mark.django_db(transaction=True)
class TestAssignmentConstraints:
    def test_only_one_active_assignment_per_institution(self, plans, institution_school, owner):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner
        )
        with pytest.raises(IntegrityError):
            InstitutionPlanAssignment.objects.create(
                institution=institution_school,
                plan=plans["STANDARD"],
                status="ACTIVE",
            )
