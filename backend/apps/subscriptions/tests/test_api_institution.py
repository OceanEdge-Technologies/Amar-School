"""Institution read API tests for OCE-50 (D61)."""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.subscriptions.tests.conftest import auth_client
from apps.users.models import User, UserStatus


@pytest.mark.django_db
class TestInstitutionEntitlementsApi:
    def test_any_active_member_can_read_snapshot(
        self,
        api_client,
        head_teacher,
        teacher_user,
        student_user,
        institution_school,
        basic_assignment,
    ):
        for user in (head_teacher, teacher_user, student_user):
            client = auth_client(api_client, user, institution_school)
            response = client.get("/api/v1/subscriptions/entitlements/")
            assert response.status_code == status.HTTP_200_OK
            body = response.json()
            assert body["institution_id"] == institution_school.id
            assert body["plan"]["code"] == "BASIC"
            assert body["plan"]["student_limit"] == 200
            assert body["plan"]["unlimited_students"] is False
            assert body["entitlements"]["result_sms"] is True
            assert body["entitlements"]["immediate_absence_sms"] is False
            assert body["usage"]["student_count"] == 0

    def test_premium_snapshot_includes_ai_entitlement(self, head_client, premium_assignment):
        body = head_client.get("/api/v1/subscriptions/entitlements/").json()
        assert body["plan"]["unlimited_students"] is True
        assert body["plan"]["student_limit"] is None
        assert body["entitlements"]["ai_tools"] is True
        assert body["entitlements"]["immediate_absence_sms"] is True

    def test_unset_coaching_limit_is_not_unlimited(
        self, api_client, coaching_director, institution_coaching, plans, owner
    ):
        from apps.subscriptions.services import SubscriptionService

        SubscriptionService.assign_plan(
            institution=institution_coaching,
            plan=plans["COACHING_CENTER"],
            actor_user=owner,
        )
        client = auth_client(api_client, coaching_director, institution_coaching)
        body = client.get("/api/v1/subscriptions/entitlements/").json()
        assert body["plan"]["student_limit"] is None
        assert body["plan"]["unlimited_students"] is False
        assert body["entitlements"]["ai_tools"] is False

    def test_no_assignment_returns_null_plan(self, head_client):
        body = head_client.get("/api/v1/subscriptions/entitlements/").json()
        assert body["plan"] is None
        assert body["entitlements"]["result_sms"] is True
        assert body["usage"]["student_count"] == 0

    def test_non_member_is_denied(self, api_client, institution_school, basic_assignment):
        stranger = User.objects.create_user(
            phone_number="+8801912345678",
            pin="1357",
            name="Stranger",
            status=UserStatus.ACTIVE,
        )
        client = auth_client(api_client, stranger, institution_school)
        response = client.get("/api/v1/subscriptions/entitlements/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_unauthenticated_is_denied(self, api_client, institution_school):
        api_client.credentials(HTTP_X_INSTITUTION_ID=str(institution_school.id))
        assert (
            api_client.get("/api/v1/subscriptions/entitlements/").status_code
            == status.HTTP_401_UNAUTHORIZED
        )
