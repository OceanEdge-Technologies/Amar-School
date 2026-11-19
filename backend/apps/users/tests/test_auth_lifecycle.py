"""Tests for authentication and session token lifecycle (AUTH-001, AUTH-005, AUTH-006, SEC-001, SEC-004, SEC-006, D08)."""

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache

from apps.common.audit.models import AuditEvent
from apps.institutions.models import Institution, InstitutionType
from apps.users.exceptions import (
    AccountInactiveError,
    AccountLockedError,
    AccountPendingError,
    AuthenticationFailedError,
    TokenExpiredError,
    TokenReplayError,
)
from apps.users.models import (
    AuthSession,
    MembershipStatus,
    UserRole,
    UserStatus,
)
from apps.users.services import (
    add_institution_membership,
    change_pin,
    login_user,
    logout_session,
    refresh_token_session,
    reset_pin,
    update_account_status,
)
from apps.users.tokens import create_token, hash_token

User = get_user_model()


@pytest.fixture(autouse=True)
def clear_test_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def institution(db):
    return Institution.objects.create(
        name="Mirpur Cantonment Public School",
        code="mcps-01",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def active_user(db, institution):
    user = User.objects.create_user(
        phone_number="+8801711000001",
        pin="1357",
        name="Rahim Ahmed",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def pending_user(db):
    return User.objects.create_user(
        phone_number="+8801711000002",
        pin="2468",
        name="Pending Candidate",
        status=UserStatus.PENDING,
    )


@pytest.fixture
def suspended_user(db):
    return User.objects.create_user(
        phone_number="+8801711000003",
        pin="7531",
        name="Suspended Account",
        status=UserStatus.SUSPENDED,
    )


@pytest.mark.django_db
class TestLoginAuthentication:
    """Test login authentication, phone/PIN validation, and lockout defenses (AUTH-001, AUTH-005, SEC-006)."""

    def test_login_successful_with_valid_phone_and_pin(self, active_user, institution):
        result = login_user(
            phone_number="01711000001",  # Unnormalized input handled
            pin="1357",
            ip_address="192.168.1.10",
            user_agent="AmarSchoolApp/1.0",
        )

        assert "access_token" in result
        assert "refresh_token" in result
        assert result["token_type"] == "Bearer"
        assert result["user"].id == active_user.id
        assert len(result["memberships"]) == 1
        assert result["memberships"][0].institution_id == institution.id

        # Verify session in database
        session = AuthSession.objects.get(id=result["session_id"])
        assert session.user == active_user
        assert session.ip_address == "192.168.1.10"
        assert session.user_agent == "AmarSchoolApp/1.0"
        assert session.is_active is True
        # Plaintext refresh token must NEVER be stored
        assert session.token_hash == hash_token(result["refresh_token"])

    def test_login_with_invalid_pin_increments_attempts(self, active_user):
        with pytest.raises(AuthenticationFailedError, match="Invalid phone number or PIN"):
            login_user(phone_number=active_user.phone_number, pin="9999")

    def test_login_with_nonexistent_user_increments_attempts(self):
        with pytest.raises(AuthenticationFailedError, match="Invalid phone number or PIN"):
            login_user(phone_number="+8801799999999", pin="1357")

    def test_login_generic_error_does_not_reveal_user_existence(self, active_user):
        # Both existent and non-existent accounts return identical error message
        with pytest.raises(AuthenticationFailedError) as exc_existent:
            login_user(phone_number=active_user.phone_number, pin="9999")

        with pytest.raises(AuthenticationFailedError) as exc_nonexistent:
            login_user(phone_number="+8801799999999", pin="9999")

        assert str(exc_existent.value) == str(exc_nonexistent.value)

    def test_login_lockout_after_5_failed_attempts(self, active_user):
        """Account is locked for 30 minutes after 5 consecutive failed PIN attempts (SEC-006)."""
        phone = active_user.phone_number

        # 4 failed attempts raise AuthenticationFailedError
        for _ in range(4):
            with pytest.raises(AuthenticationFailedError):
                login_user(phone_number=phone, pin="9999")

        # 5th failed attempt triggers lockout
        with pytest.raises(AccountLockedError, match="temporarily locked"):
            login_user(phone_number=phone, pin="9999")

        # 6th attempt even with VALID PIN is immediately blocked by lockout
        with pytest.raises(AccountLockedError, match="temporarily locked"):
            login_user(phone_number=phone, pin="1357")

    def test_login_blocked_for_pending_user(self, pending_user):
        with pytest.raises(AccountPendingError, match="pending approval"):
            login_user(phone_number=pending_user.phone_number, pin="2468")

    def test_login_blocked_for_suspended_or_inactive_user(self, suspended_user):
        with pytest.raises(AccountInactiveError, match="inactive or suspended"):
            login_user(phone_number=suspended_user.phone_number, pin="7531")

    def test_login_success_clears_failed_attempts(self, active_user):
        phone = active_user.phone_number

        # 3 failed attempts
        for _ in range(3):
            with pytest.raises(AuthenticationFailedError):
                login_user(phone_number=phone, pin="9999")

        # Successful login resets the counter
        res = login_user(phone_number=phone, pin="1357")
        assert "access_token" in res

        # After successful login, user gets full 5 attempts again
        for _ in range(4):
            with pytest.raises(AuthenticationFailedError):
                login_user(phone_number=phone, pin="9999")


@pytest.mark.django_db
class TestTokenRefreshAndRotation:
    """Test refresh token rotation (RTR) and replay attack mitigation (SEC-004, D08)."""

    def test_refresh_token_rotation_issues_new_tokens(self, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        old_refresh = login_res["refresh_token"]

        # Refresh
        refresh_res = refresh_token_session(refresh_token=old_refresh)
        new_access = refresh_res["access_token"]
        new_refresh = refresh_res["refresh_token"]

        assert new_access != login_res["access_token"]
        assert new_refresh != old_refresh

        # Old session is now rotated
        old_session = AuthSession.objects.get(id=login_res["session_id"])
        assert old_session.rotated_at is not None
        assert old_session.is_active is False

        # Can refresh again using the new refresh token
        second_refresh_res = refresh_token_session(refresh_token=new_refresh)
        assert second_refresh_res["refresh_token"] != new_refresh

    def test_replay_attack_detection_revokes_all_family_sessions(self, active_user):
        """Replaying a previously rotated refresh token revokes all sessions in its family (D08 4)."""
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        original_refresh = login_res["refresh_token"]

        # Valid rotation
        rotated_res = refresh_token_session(refresh_token=original_refresh)
        current_valid_refresh = rotated_res["refresh_token"]

        # Attacker replays the original already-rotated refresh token
        with pytest.raises(TokenReplayError, match="(?i)replay detected"):
            refresh_token_session(refresh_token=original_refresh)

        # The current valid refresh token in that family is now also revoked!
        with pytest.raises(TokenReplayError, match="(?i)replay detected"):
            refresh_token_session(refresh_token=current_valid_refresh)

    def test_refresh_expired_token_fails(self, active_user):
        expired_token = create_token(
            {"sub": str(active_user.id), "type": "refresh", "jti": "dummy"},
            lifetime_seconds=-10,
        )
        with pytest.raises(TokenExpiredError, match="(?i)expired"):
            refresh_token_session(refresh_token=expired_token)

    def test_refresh_with_revoked_session_fails(self, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        session = AuthSession.objects.get(id=login_res["session_id"])
        session.revoke()

        with pytest.raises(TokenReplayError, match="(?i)replay detected"):
            refresh_token_session(refresh_token=login_res["refresh_token"])

    def test_refresh_for_deactivated_user_fails(self, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        active_user.status = UserStatus.SUSPENDED
        active_user.is_active = False
        active_user.save()

        with pytest.raises(AccountInactiveError, match="inactive or suspended"):
            refresh_token_session(refresh_token=login_res["refresh_token"])


@pytest.mark.django_db
class TestLogoutAndSessionRevocation:
    """Test logout, credential changes, and session invalidation policies (SEC-004, SEC-005, D08)."""

    def test_logout_revokes_single_session(self, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        session = AuthSession.objects.get(id=login_res["session_id"])
        assert session.is_active is True

        logout_session(refresh_token=login_res["refresh_token"])
        session.refresh_from_db()
        assert session.is_active is False
        assert session.revoked_at is not None

    def test_logout_all_devices_revokes_all_sessions(self, active_user):
        """User can have multiple device sessions; logout with all_devices revokes all (SEC-005)."""
        res1 = login_user(phone_number=active_user.phone_number, pin="1357", user_agent="Device 1")
        res2 = login_user(phone_number=active_user.phone_number, pin="1357", user_agent="Device 2")

        session1 = AuthSession.objects.get(id=res1["session_id"])
        session2 = AuthSession.objects.get(id=res2["session_id"])
        assert session1.is_active is True
        assert session2.is_active is True

        logout_session(user=active_user, all_devices=True)

        session1.refresh_from_db()
        session2.refresh_from_db()
        assert session1.is_active is False
        assert session2.is_active is False
        assert AuditEvent.all_objects.filter(action_code="auth.sessions.all_revoked").exists()

    def test_pin_change_revokes_all_active_sessions(self, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        session = AuthSession.objects.get(id=login_res["session_id"])
        assert session.is_active is True

        change_pin(user=active_user, old_pin="1357", new_pin="2468")

        session.refresh_from_db()
        assert session.is_active is False
        assert session.revoked_at is not None

    def test_pin_reset_revokes_all_active_sessions(self, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        session = AuthSession.objects.get(id=login_res["session_id"])
        assert session.is_active is True

        reset_pin(user=active_user, new_pin="7531")

        session.refresh_from_db()
        assert session.is_active is False

    def test_account_status_change_to_inactive_revokes_sessions(self, active_user):
        login_res = login_user(phone_number=active_user.phone_number, pin="1357")
        session = AuthSession.objects.get(id=login_res["session_id"])
        assert session.is_active is True

        update_account_status(user=active_user, new_status=UserStatus.SUSPENDED)

        session.refresh_from_db()
        assert session.is_active is False
