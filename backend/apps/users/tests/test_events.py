"""Tests for User and Membership structured audit logging."""

from unittest.mock import patch

import pytest

from apps.institutions.models import Institution
from apps.users.events import (
    log_account_status_changed,
    log_membership_approved,
    log_membership_created,
    log_membership_rejected,
    log_membership_status_changed,
    log_otp_failed,
    log_otp_requested,
    log_otp_verified,
    log_pin_changed,
    log_pin_reset,
    log_user_registered,
    logger,
)
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    OTPChallenge,
    OTPPurpose,
    OTPStatus,
    User,
    UserRole,
    UserStatus,
)


@pytest.mark.django_db
class TestAuditEvents:
    @pytest.fixture(autouse=True)
    def setup(self):
        self.inst = Institution.objects.create(name="School Audit", code="aud-01")
        self.user = User.objects.create_user(phone_number="01711999999", pin="5829")
        self.membership = InstitutionMembership.objects.create(
            institution=self.inst, user=self.user, role=UserRole.TEACHER
        )

    def test_log_user_registered(self):
        with patch.object(logger, "info") as mock_log:
            log_user_registered(self.user)
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            assert "User registered: id=" in args[0]
            assert kwargs["extra"]["event_type"] == "user.registered"
            assert kwargs["extra"]["user_id"] == self.user.id

    def test_log_pin_changed_never_logs_plaintext_pin(self):
        with patch.object(logger, "info") as mock_log:
            log_pin_changed(self.user)
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            assert "User PIN changed:" in args[0]
            # Strictly verify no PIN digits or plaintext in log
            assert "5829" not in args[0]
            assert "pin" not in kwargs["extra"]
            assert kwargs["extra"]["event_type"] == "user.pin_changed"

    def test_log_pin_reset_never_logs_plaintext_pin(self):
        with patch.object(logger, "info") as mock_log:
            log_pin_reset(self.user)
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            assert "User PIN reset:" in args[0]
            assert "5829" not in args[0]
            assert "pin" not in kwargs["extra"]
            assert kwargs["extra"]["event_type"] == "user.pin_reset"

    def test_log_account_status_changed(self):
        with patch.object(logger, "info") as mock_log:
            log_account_status_changed(self.user, UserStatus.ACTIVE, UserStatus.SUSPENDED)
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            assert "User status changed:" in args[0]
            assert kwargs["extra"]["event_type"] == "user.status_changed"
            assert kwargs["extra"]["old_status"] == UserStatus.ACTIVE
            assert kwargs["extra"]["new_status"] == UserStatus.SUSPENDED

    def test_log_membership_created(self):
        with patch.object(logger, "info") as mock_log:
            log_membership_created(self.membership)
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            assert "Membership created: id=" in args[0]
            assert kwargs["extra"]["event_type"] == "membership.created"
            assert kwargs["extra"]["role"] == UserRole.TEACHER

    def test_log_membership_status_changed(self):
        with patch.object(logger, "info") as mock_log:
            log_membership_status_changed(
                self.membership, MembershipStatus.ACTIVE, MembershipStatus.SUSPENDED
            )
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            assert "Membership status changed: id=" in args[0]
            assert kwargs["extra"]["event_type"] == "membership.status_changed"
            assert kwargs["extra"]["old_status"] == MembershipStatus.ACTIVE
            assert kwargs["extra"]["new_status"] == MembershipStatus.SUSPENDED

    def test_log_otp_events(self):
        challenge = OTPChallenge.objects.create(
            phone_number="+8801712345678",
            purpose=OTPPurpose.REGISTRATION,
            otp_hash="hashed",
            status=OTPStatus.PENDING,
            expires_at="2026-11-15T12:00:00Z",
            resend_available_at="2026-11-15T12:00:00Z",
        )
        with patch.object(logger, "info") as mock_info:
            log_otp_requested(challenge)
            mock_info.assert_called_once()
            _, kwargs = mock_info.call_args
            assert kwargs["extra"]["event_type"] == "otp.requested"
            assert kwargs["extra"]["phone_number"] == "+8801712345678"

        with patch.object(logger, "info") as mock_info:
            log_otp_verified(challenge)
            mock_info.assert_called_once()
            _, kwargs = mock_info.call_args
            assert kwargs["extra"]["event_type"] == "otp.verified"

        with patch.object(logger, "warning") as mock_warn:
            log_otp_failed(challenge, reason="INCORRECT_CODE")
            mock_warn.assert_called_once()
            _, kwargs = mock_warn.call_args
            assert kwargs["extra"]["event_type"] == "otp.failed"
            assert kwargs["extra"]["reason"] == "INCORRECT_CODE"

    def test_log_membership_approved_and_rejected(self):
        with patch.object(logger, "info") as mock_info:
            log_membership_approved(self.membership)
            mock_info.assert_called_once()
            _, kwargs = mock_info.call_args
            assert kwargs["extra"]["event_type"] == "membership.approved"
            assert kwargs["extra"]["role"] == UserRole.TEACHER

        with patch.object(logger, "info") as mock_info:
            log_membership_rejected(self.membership, reason="Test Reason")
            mock_info.assert_called_once()
            _, kwargs = mock_info.call_args
            assert kwargs["extra"]["event_type"] == "membership.rejected"
            assert kwargs["extra"]["reason"] == "Test Reason"
