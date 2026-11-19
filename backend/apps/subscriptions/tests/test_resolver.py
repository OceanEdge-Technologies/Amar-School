"""Backward-compatibility tests for entitlement resolution and introspection."""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.subscriptions.constants import MANDATORY_ENTITLEMENTS
from apps.subscriptions.models import PlanEntitlement
from apps.subscriptions.services import SubscriptionService
from apps.users.permissions import (
    get_institution_entitlements,
    get_institution_plan,
    has_plan_entitlement,
)


@pytest.mark.django_db
class TestResolver:
    def test_db_assignment_overrides_legacy_settings(self, plans, institution_school, owner):
        institution_school.settings = {"plan": "BASIC"}
        institution_school.save(update_fields=["settings"])

        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["PREMIUM"], actor_user=owner
        )
        institution_school.refresh_from_db()

        assert get_institution_plan(institution_school) == "PREMIUM"
        assert has_plan_entitlement(institution_school, "ai_tools") is True

    def test_legacy_settings_still_used_without_assignment(self, institution_school):
        institution_school.settings = {"plan": "PREMIUM"}
        institution_school.save(update_fields=["settings"])

        assert get_institution_plan(institution_school) == "PREMIUM"
        assert has_plan_entitlement(institution_school, "ai_tools") is True

    def test_custom_legacy_entitlements_keep_mandatory_codes(self, institution_school):
        institution_school.settings = {"entitlements": ["ai_tools"]}
        institution_school.save(update_fields=["settings"])

        entitlements = get_institution_entitlements(institution_school)
        assert "ai_tools" in entitlements
        assert MANDATORY_ENTITLEMENTS <= entitlements

    def test_mandatory_codes_survive_missing_db_rows(self, plans, institution_school, owner):
        assignment = SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner
        )
        # Remove a mandatory grant directly; resolution must still include it (D66).
        PlanEntitlement.objects.filter(
            plan=assignment.plan, entitlement__code="result_sms"
        ).delete()

        assert has_plan_entitlement(institution_school, "result_sms") is True

    def test_cache_invalidated_after_reassignment(self, plans, institution_school, owner):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner
        )
        assert get_institution_plan(institution_school) == "BASIC"

        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["PREMIUM"], actor_user=owner
        )
        assert get_institution_plan(institution_school) == "PREMIUM"


@pytest.mark.django_db
class TestIntrospectionShape:
    def test_me_permissions_still_exposes_plan_and_entitlements(
        self, head_client, premium_assignment
    ):
        response = head_client.get("/api/v1/auth/me/permissions/")
        assert response.status_code == status.HTTP_200_OK
        body = response.json()
        assert body["plan"] == "PREMIUM"
        assert "entitlements" in body
        assert "ai_tools" in body["entitlements"]
        assert "permissions" in body
