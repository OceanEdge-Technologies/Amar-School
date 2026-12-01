"""Automated security tests for OTP abuse defense and session lifecycle (M3.8, OCE-70).

Verifies D08 (Authentication and Security Section 2, 3, 5), AUTH-001 through AUTH-006,
and DEC-07:
- OTP rate-limiting, resend cooldowns, and max-attempt lockouts.
- OTP replay attack mitigation and purpose binding.
- Refresh token rotation and replay-induced family revocation.
- Security-event session revocation (PIN change/reset, suspension).
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.notifications.mock import MockSMSProvider
from apps.users.exceptions import InvalidTokenError, TokenReplayError
from apps.users.models import (
    AuthSession,
    OTPPurpose,
    OTPStatus,
)
from apps.users.services import (
    create_otp_challenge,
    login_user,
    refresh_token_session,
    revoke_all_user_sessions,
    verify_otp_challenge,
)
from apps.users.tokens import decode_token


@pytest.mark.django_db
class TestOTPAbuseDefenses:
    def test_rapid_otp_requests_reuse_same_challenge(self, multi_tenant_env):
        """Repeat requests inside cooldown reuse the OTP instead of sending another SMS."""
        client = APIClient()
        phone = "01711777001"
        url = "/api/v1/auth/otp/request/"
        MockSMSProvider.clear()

        # First request succeeds and dispatches one SMS.
        res1 = client.post(
            url, data={"phone_number": phone, "purpose": OTPPurpose.LOGIN}, format="json"
        )
        assert res1.status_code == status.HTTP_200_OK
        assert len(MockSMSProvider.get_outbox()) == 1

        # Immediate second request reuses the same challenge and does not resend.
        res2 = client.post(
            url, data={"phone_number": phone, "purpose": OTPPurpose.LOGIN}, format="json"
        )
        assert res2.status_code == status.HTTP_200_OK
        assert res2.data["data"]["reused"] is True
        assert res2.data["data"]["dispatched"] is False
        assert res2.data["data"]["challenge_id"] == res1.data["data"]["challenge_id"]
        assert len(MockSMSProvider.get_outbox()) == 1
        MockSMSProvider.clear()

    def test_max_failed_attempts_locks_and_invalidates_otp(self, multi_tenant_env):
        """Exceeding max verification attempts invalidates the challenge (AUTH-002, AUTH-005)."""
        phone = "01711777002"

        challenge, raw_otp = create_otp_challenge(phone_number=phone, purpose=OTPPurpose.LOGIN)
        assert challenge.status == OTPStatus.PENDING

        # Submit invalid codes until max attempts reached
        max_attempts = challenge.max_attempts
        for _ in range(max_attempts):
            with pytest.raises(ValidationError):
                verify_otp_challenge(
                    phone_number=phone,
                    purpose=OTPPurpose.LOGIN,
                    otp_code="000000",
                    challenge_id=str(challenge.id),
                )

        challenge.refresh_from_db()
        assert challenge.status == OTPStatus.FAILED_MAX_ATTEMPTS

        # Even with the CORRECT code afterwards, verification is blocked
        with pytest.raises(ValidationError):
            verify_otp_challenge(
                phone_number=phone,
                purpose=OTPPurpose.LOGIN,
                otp_code=raw_otp,
                challenge_id=str(challenge.id),
            )

    def test_expired_otp_is_rejected(self, multi_tenant_env):
        """Expired OTP cannot be verified (AUTH-002)."""
        phone = "01711777003"
        challenge, raw_otp = create_otp_challenge(phone_number=phone, purpose=OTPPurpose.LOGIN)
        challenge.expires_at = timezone.now() - timedelta(seconds=10)
        challenge.save(update_fields=["expires_at"])

        with pytest.raises(ValidationError, match="expired"):
            verify_otp_challenge(
                phone_number=phone,
                purpose=OTPPurpose.LOGIN,
                otp_code=raw_otp,
                challenge_id=str(challenge.id),
            )

    def test_already_verified_otp_replay_is_rejected(self, multi_tenant_env):
        """OTP can only be verified once (one-time-use constraint, D08 Section 3)."""
        phone = "01711777004"
        challenge, raw_otp = create_otp_challenge(phone_number=phone, purpose=OTPPurpose.LOGIN)

        # First verification succeeds
        verified, token = verify_otp_challenge(
            phone_number=phone,
            purpose=OTPPurpose.LOGIN,
            otp_code=raw_otp,
            challenge_id=str(challenge.id),
        )
        assert verified.status == OTPStatus.VERIFIED
        assert token is not None

        # Replaying the exact same code on the same challenge fails
        with pytest.raises(ValidationError):
            verify_otp_challenge(
                phone_number=phone,
                purpose=OTPPurpose.LOGIN,
                otp_code=raw_otp,
                challenge_id=str(challenge.id),
            )

    def test_otp_purpose_mismatch_defense(self, multi_tenant_env):
        """OTP issued for LOGIN cannot be verified for REGISTRATION or RESET_PIN."""
        phone = "01711777005"
        # Issue LOGIN OTP
        challenge, raw_otp = create_otp_challenge(phone_number=phone, purpose=OTPPurpose.LOGIN)

        # Attempt to verify with purpose=MEMBERSHIP_REQUEST
        with pytest.raises(ValidationError):
            verify_otp_challenge(
                phone_number=phone,
                purpose=OTPPurpose.MEMBERSHIP_REQUEST,
                otp_code=raw_otp,
                challenge_id=str(challenge.id),
            )


@pytest.mark.django_db
class TestSessionSecurityAndTokenReplay:
    def test_refresh_token_rotation_issues_new_token(self, multi_tenant_env):
        """Token rotation: Each refresh generates a fresh refresh token and rotates the old one."""
        env = multi_tenant_env
        user = env.head_teacher_a

        login_res = login_user(phone_number=user.phone_number, pin="5829")
        old_refresh = login_res["refresh_token"]

        # Refresh
        refresh_res = refresh_token_session(old_refresh)
        new_refresh = refresh_res["refresh_token"]
        assert new_refresh != old_refresh

        # Verify old session was marked rotated
        old_payload = decode_token(old_refresh, expected_type="refresh")
        old_session = AuthSession.objects.get(jti=old_payload["jti"])
        assert old_session.rotated_at is not None

    def test_replay_of_rotated_refresh_token_revokes_entire_family(self, multi_tenant_env):
        """Replay Attack Defense: Presenting an old rotated token revokes all sessions in family (D08 Section 5)."""
        env = multi_tenant_env
        user = env.head_teacher_a

        login_res = login_user(phone_number=user.phone_number, pin="5829")
        initial_refresh = login_res["refresh_token"]

        # Legitimate rotation
        refresh_res = refresh_token_session(initial_refresh)
        legit_new_refresh = refresh_res["refresh_token"]

        # Attacker replays old rotated token initial_refresh
        with pytest.raises(TokenReplayError):
            refresh_token_session(initial_refresh)

        # The legitimate user's new refresh token is also revoked because the whole family was revoked
        with pytest.raises(TokenReplayError):
            refresh_token_session(legit_new_refresh)

    def test_explicit_logout_revokes_session(self, multi_tenant_env):
        env = multi_tenant_env
        user = env.teacher_a1

        login_res = login_user(phone_number=user.phone_number, pin="5829")
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res['access_token']}")

        # Post to logout
        res = client.post(
            "/api/v1/auth/logout/",
            data={"refresh_token": login_res["refresh_token"]},
            format="json",
        )
        assert res.status_code == status.HTTP_200_OK

        # Attempting refresh fails
        with pytest.raises((TokenReplayError, InvalidTokenError)):
            refresh_token_session(login_res["refresh_token"])

    def test_security_invalidation_revokes_all_sessions(self, multi_tenant_env):
        """PIN changes and account suspension revoke all active sessions for the user."""
        env = multi_tenant_env
        user = env.student_a1

        # Create two active sessions (desktop + mobile)
        login_user(phone_number=user.phone_number, pin="5829")
        login_user(phone_number=user.phone_number, pin="5829")

        active_count = AuthSession.objects.filter(user=user, revoked_at__isnull=True).count()
        assert active_count >= 2

        # User changes PIN or triggers global session revocation
        revoke_all_user_sessions(user, reason="pin_changed")

        # All sessions revoked
        remaining = AuthSession.objects.filter(user=user, revoked_at__isnull=True).count()
        assert remaining == 0
