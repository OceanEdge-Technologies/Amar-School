"""Tests for User and Membership structured audit logging."""

from unittest.mock import patch

import pytest

from apps.institutions.models import Institution
from apps.users.events import (
    log_account_status_changed,
    log_membership_created,
    log_membership_status_changed,
    log_pin_changed,
    log_pin_reset,
    log_user_registered,
    logger,
)
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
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
            assert "5829" not in str(args)
            assert "5829" not in str(kwargs)
            assert kwargs["extra"]["event_type"] == "user.pin_changed"

    def test_log_pin_reset_never_logs_plaintext_pin(self):
        with patch.object(logger, "info") as mock_log:
            log_pin_reset(self.user)
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            assert "User PIN reset:" in args[0]
            assert "5829" not in str(args)
            assert "5829" not in str(kwargs)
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
