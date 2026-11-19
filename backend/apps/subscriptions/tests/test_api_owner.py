"""Owner API tests for OCE-50 (permissions, CRUD, constraints, assignments)."""

from __future__ import annotations

import uuid

import pytest
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.subscriptions.models import InstitutionPlanAssignment
from apps.subscriptions.tests.conftest import auth_client


@pytest.mark.django_db
class TestOwnerPermissions:
    def test_superuser_can_list_plans(self, owner_client, plans):
        response = owner_client.get("/api/v1/platform/plans/")
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["count"] == 4

    def test_staff_can_list_plans(self, api_client, staff_user, plans):
        client = auth_client(api_client, staff_user)
        assert client.get("/api/v1/platform/plans/").status_code == status.HTTP_200_OK

    def test_head_teacher_is_denied(self, head_client, plans):
        assert head_client.get("/api/v1/platform/plans/").status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_and_student_are_denied(
        self, api_client, teacher_user, student_user, institution_school, plans
    ):
        for user in (teacher_user, student_user):
            client = auth_client(api_client, user, institution_school)
            assert client.get("/api/v1/platform/plans/").status_code == status.HTTP_403_FORBIDDEN

    def test_unauthenticated_is_denied(self, api_client, plans):
        assert api_client.get("/api/v1/platform/plans/").status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.django_db
class TestPlanOwnerApi:
    def test_create_plan(self, owner_client):
        response = owner_client.post(
            "/api/v1/platform/plans/",
            data={
                "code": "custom",
                "name": "Custom Plan",
                "institution_type": "SCHOOL",
                "price_amount": "900.00",
                "student_limit": 50,
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        body = response.json()
        assert body["code"] == "CUSTOM"
        assert body["entitlements"]["result_sms"] is True
        assert body["entitlements"]["ai_tools"] is False

    def test_patch_plan_in_place(self, owner_client, plans):
        response = owner_client.patch(
            f"/api/v1/platform/plans/{plans['BASIC'].id}/",
            data={"name": "School Basic Plus"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["name"] == "School Basic Plus"
        assert AuditEvent.all_objects.filter(action_code="subscription.plan.updated").exists()

    def test_mandatory_entitlement_cannot_be_disabled(self, owner_client, plans):
        response = owner_client.put(
            f"/api/v1/platform/plans/{plans['BASIC'].id}/entitlements/",
            data={"entitlements": {"result_sms": False}},
            format="json",
        )
        assert response.status_code == status.HTTP_409_CONFLICT
        assert response.json()["error"]["code"] == "MANDATORY_ENTITLEMENT"

    def test_premium_only_entitlement_rejected_on_basic(self, owner_client, plans):
        response = owner_client.put(
            f"/api/v1/platform/plans/{plans['BASIC'].id}/entitlements/",
            data={"entitlements": {"ai_tools": True}},
            format="json",
        )
        assert response.status_code == status.HTTP_409_CONFLICT
        assert response.json()["error"]["code"] == "PLAN_CONSTRAINT_VIOLATION"

    def test_unknown_entitlement_rejected(self, owner_client, plans):
        response = owner_client.put(
            f"/api/v1/platform/plans/{plans['BASIC'].id}/entitlements/",
            data={"entitlements": {"daily_attendance_sms": True}},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.json()["error"]["code"] == "UNKNOWN_ENTITLEMENT"

    def test_plan_not_found_envelope(self, owner_client):
        response = owner_client.get(f"/api/v1/platform/plans/{uuid.uuid4()}/")
        assert response.status_code == status.HTTP_404_NOT_FOUND
        assert response.json()["error"]["code"] == "PLAN_NOT_FOUND"

    def test_institutions_list_shows_current_plan(
        self, owner_client, plans, institution_school, owner
    ):
        from apps.subscriptions.services import SubscriptionService

        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["BASIC"], actor_user=owner
        )
        response = owner_client.get("/api/v1/platform/institutions/?search=Dhaka")
        assert response.status_code == status.HTTP_200_OK
        result = response.json()["results"][0]
        assert result["current_plan"]["code"] == "BASIC"


@pytest.mark.django_db
class TestAssignmentOwnerApi:
    def test_assign_plan_and_preserve_history(self, owner_client, plans, institution_school, owner):
        first = owner_client.post(
            f"/api/v1/platform/institutions/{institution_school.id}/plan-assignments/",
            data={"plan_id": str(plans["BASIC"].id), "note": "initial"},
            format="json",
        )
        assert first.status_code == status.HTTP_201_CREATED

        second = owner_client.post(
            f"/api/v1/platform/institutions/{institution_school.id}/plan-assignments/",
            data={"plan_id": str(plans["PREMIUM"].id)},
            format="json",
        )
        assert second.status_code == status.HTTP_201_CREATED

        history = owner_client.get(
            f"/api/v1/platform/institutions/{institution_school.id}/plan-assignments/"
        )
        assert history.json()["count"] == 2
        statuses = {row["status"] for row in history.json()["results"]}
        assert statuses == {"ACTIVE", "SUPERSEDED"}
        assert (
            InstitutionPlanAssignment.objects.filter(
                institution=institution_school, status="ACTIVE"
            ).count()
            == 1
        )

    def test_institution_type_mismatch_is_rejected(self, owner_client, plans, institution_coaching):
        response = owner_client.post(
            f"/api/v1/platform/institutions/{institution_coaching.id}/plan-assignments/",
            data={"plan_id": str(plans["BASIC"].id)},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_institution_not_found_envelope(self, owner_client, plans):
        response = owner_client.get("/api/v1/platform/institutions/999999/plan-assignments/")
        assert response.status_code == status.HTTP_404_NOT_FOUND
        assert response.json()["error"]["code"] == "INSTITUTION_NOT_FOUND"
