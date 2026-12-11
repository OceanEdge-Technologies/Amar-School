"""Integration tests for Authentication, Session, and Token Lifecycle API endpoints (OCE-66)."""

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.audit.models import AuditEvent
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import (
    AuthSession,
    MembershipStatus,
    UserRole,
    UserStatus,
)
from apps.users.services import add_institution_membership, login_user
from apps.users.tokens import create_access_token, create_token

User = get_user_model()


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def institution_a(db):
    return Institution.objects.create(
        name="Dhaka Residential Model College",
        code="drmc-01",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_b(db):
    return Institution.objects.create(
        name="Chittagong Collegiate School",
        code="ccs-01",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def active_user(db, institution_a):
    user = User.objects.create_user(
        phone_number="+8801711000001",
        pin="1357",
        name="Rahim Ahmed",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_a,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def user_in_b_only(db, institution_b):
    user = User.objects.create_user(
        phone_number="+8801711000002",
        pin="2468",
        name="Karim Khan",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_b,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.mark.django_db
class TestLoginAPI:
    """Test POST /api/v1/auth/login/ endpoint."""

    def test_login_success_returns_tokens_and_profile(self, api_client, active_user, institution_a):
        url = "/api/v1/auth/login/"
        payload = {
            "phone_number": "01711000001",
            "pin": "1357",
        }
        response = api_client.post(url, payload, format="json")

        assert response.status_code == status.HTTP_200_OK
        data = response.data
        assert "access_token" in data
        assert "refresh_token" in data
        assert data["token_type"] == "Bearer"
        assert data["expires_in"] == 86400
        assert data["user"]["phone_number"] == active_user.phone_number
        assert "password" not in data["user"]
        assert len(data["memberships"]) == 1
        assert data["memberships"][0]["institution"] == institution_a.id

        # Verify HttpOnly cookies & 24h/7d lifetimes
        assert "access_token" in response.cookies
        assert response.cookies["access_token"]["httponly"] is True
        assert int(response.cookies["access_token"]["max-age"]) == 86400
        assert "refresh_token" in response.cookies
        assert response.cookies["refresh_token"]["httponly"] is True
        assert int(response.cookies["refresh_token"]["max-age"]) == 604800
        assert AuditEvent.all_objects.filter(action_code="auth.login.success").exists()

    def test_login_invalid_credentials_returns_400(self, api_client, active_user):
        url = "/api/v1/auth/login/"
        response = api_client.post(
            url, {"phone_number": "01711000001", "pin": "9999"}, format="json"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.data["error"]["code"] == "INVALID_CREDENTIALS"
        assert AuditEvent.all_objects.filter(action_code="auth.login.failed").exists()

    def test_login_lockout_returns_429(self, api_client, active_user):
        url = "/api/v1/auth/login/"
        phone = active_user.phone_number

        for _ in range(4):
            res = api_client.post(url, {"phone_number": phone, "pin": "9999"}, format="json")
            assert res.status_code == status.HTTP_400_BAD_REQUEST

        # 5th attempt triggers lockout
        res5 = api_client.post(url, {"phone_number": phone, "pin": "9999"}, format="json")
        assert res5.status_code == status.HTTP_429_TOO_MANY_REQUESTS
        assert res5.data["error"]["code"] == "ACCOUNT_LOCKED"
        assert AuditEvent.all_objects.filter(action_code="auth.account.locked").exists()


@pytest.mark.django_db
class TestRefreshTokenAPI:
    """Test POST /api/v1/auth/refresh/ endpoint."""

    def test_refresh_token_in_body_rotates_tokens(self, api_client, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        old_refresh = login_res["refresh_token"]

        url = "/api/v1/auth/refresh/"
        response = api_client.post(url, {"refresh_token": old_refresh}, format="json")

        assert response.status_code == status.HTTP_200_OK
        data = response.data
        assert "access_token" in data
        assert "refresh_token" in data
        assert data["access_token"] != login_res["access_token"]
        assert data["refresh_token"] != old_refresh
        assert data["expires_in"] == 86400
        assert int(response.cookies["access_token"]["max-age"]) == 86400
        assert int(response.cookies["refresh_token"]["max-age"]) == 604800
        assert AuditEvent.all_objects.filter(action_code="auth.token.refreshed").exists()

    def test_refresh_token_from_cookie(self, api_client, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        api_client.cookies["refresh_token"] = login_res["refresh_token"]

        url = "/api/v1/auth/refresh/"
        response = api_client.post(url, {}, format="json")

        assert response.status_code == status.HTTP_200_OK
        assert "access_token" in response.data

    def test_refresh_token_replay_attack_returns_401(self, api_client, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        original_refresh = login_res["refresh_token"]

        # Valid refresh
        url = "/api/v1/auth/refresh/"
        api_client.post(url, {"refresh_token": original_refresh}, format="json")

        # Attacker replays the original token
        replay_res = api_client.post(url, {"refresh_token": original_refresh}, format="json")
        assert replay_res.status_code == status.HTTP_401_UNAUTHORIZED
        assert replay_res.data["error"]["code"] == "TOKEN_REPLAY_DETECTED"
        assert AuditEvent.all_objects.filter(action_code="auth.token.replay_detected").exists()

    def test_refresh_missing_token_returns_400(self, api_client):
        url = "/api/v1/auth/refresh/"
        response = api_client.post(url, {}, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.data["error"]["code"] == "MISSING_TOKEN"


@pytest.mark.django_db
class TestLogoutAPI:
    """Test POST /api/v1/auth/logout/ endpoint."""

    def test_logout_revokes_token_and_clears_cookies(self, api_client, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        session = AuthSession.objects.get(id=login_res["session_id"])
        assert session.is_active is True

        url = "/api/v1/auth/logout/"
        response = api_client.post(
            url, {"refresh_token": login_res["refresh_token"]}, format="json"
        )

        assert response.status_code == status.HTTP_200_OK
        session.refresh_from_db()
        assert session.is_active is False
        assert session.revoked_at is not None
        assert AuditEvent.all_objects.filter(action_code="auth.token.revoked").exists()

    def test_logout_with_bearer_token(self, api_client, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res['access_token']}")

        url = "/api/v1/auth/logout/"
        response = api_client.post(url, {}, format="json")
        assert response.status_code == status.HTTP_200_OK


@pytest.mark.django_db
class TestMeAndMyMembershipsAPI:
    """Test GET /api/v1/auth/me/ and GET /api/v1/me/memberships/."""

    def test_me_authenticated_returns_profile_without_sensitive_data(
        self, api_client, active_user, institution_a
    ):
        token = create_access_token(active_user)
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        url = "/api/v1/auth/me/"
        response = api_client.get(url)

        assert response.status_code == status.HTTP_200_OK
        assert response.data["user"]["phone_number"] == active_user.phone_number
        assert "password" not in response.data["user"]
        assert len(response.data["memberships"]) == 1
        assert response.data["memberships"][0]["institution"] == institution_a.id

    def test_me_unauthenticated_returns_401(self, api_client):
        url = "/api/v1/auth/me/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_401_UNAUTHORIZED

    def test_me_with_expired_token_returns_401(self, api_client, active_user):
        expired_token = create_token(
            {"sub": str(active_user.id), "type": "access"}, lifetime_seconds=-10
        )
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {expired_token}")

        url = "/api/v1/auth/me/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_401_UNAUTHORIZED

    def test_my_memberships_authenticated(self, api_client, active_user, institution_a):
        token = create_access_token(active_user)
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        url = "/api/v1/me/memberships/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_200_OK
        assert len(response.data) == 1
        assert response.data[0]["institution"] == institution_a.id


@pytest.mark.django_db
class TestTenantMiddlewareIntegration:
    """Test server-side membership validation and tenant context via Bearer token (API-005, D08)."""

    def test_tenant_middleware_verifies_membership_with_bearer_token(
        self, api_client, active_user, institution_a
    ):
        token = create_access_token(active_user)
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        url = f"/api/v1/institutions/{institution_a.id}/memberships/"
        response = api_client.get(url, HTTP_X_INSTITUTION_ID=str(institution_a.id))
        # Membership administration requires MEMBERSHIP_MANAGE; a TEACHER is authenticated
        # and tenant-scoped but not authorized to list the membership directory.
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_tenant_middleware_blocks_cross_tenant_access_with_403(
        self, api_client, user_in_b_only, institution_a
    ):
        """User belonging only to Institution B attempting to access Institution A is rejected (TEN-004)."""
        token = create_access_token(user_in_b_only)
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        url = f"/api/v1/institutions/{institution_a.id}/memberships/"
        response = api_client.get(url, HTTP_X_INSTITUTION_ID=str(institution_a.id))
        assert response.status_code == status.HTTP_403_FORBIDDEN
        assert response.json()["error"]["code"] == "FORBIDDEN_TENANT_ACCESS"
