"""Automated security tests for credential handling and log redaction (M3.8, OCE-70).

Verifies PRD AUTH-004, D08 Section 9 & 10, and SEC-001:
- Cryptographic one-way hashing of PINs and OTP secrets.
- Absence of plaintext credentials in database tables and model instances.
- Zero credential leakage in API responses, serializers, and error messages.
- Elimination of raw PINs, OTP codes, and tokens from application loggers.
- Sensitive data filter enforcement on structured logging.
"""

from __future__ import annotations

import logging
from unittest.mock import patch

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.api.logging import SensitiveDataFilter
from apps.users.events import (
    log_otp_requested,
    log_pin_changed,
)
from apps.users.models import OTPChallenge, OTPPurpose, User
from apps.users.serializers import UserSerializer
from apps.users.services import create_otp_challenge


@pytest.mark.django_db
class TestCredentialStorageSecurity:
    def test_pin_stored_as_cryptographic_hash(self, multi_tenant_env):
        """PINs must be cryptographically hashed; plaintext is never persisted (AUTH-004)."""
        raw_pin = "5829"
        user = User.objects.create_user(phone_number="01711666001", pin=raw_pin, name="Crypto Test")

        # Refresh raw values from database
        db_user = User.objects.get(id=user.id)
        assert db_user.password != raw_pin
        assert raw_pin not in db_user.password
        # Must be stored as a cryptographic hash (using Django password hasher scheme)
        assert "$" in db_user.password
        assert any(db_user.password.startswith(algo) for algo in ("pbkdf2_", "argon2", "md5$"))

        # Verification through check_pin succeeds, but check against wrong PIN fails
        assert db_user.check_pin(raw_pin) is True
        assert db_user.check_pin("9999") is False

    def test_otp_code_stored_as_one_way_hash(self, multi_tenant_env):
        """OTP codes must be stored as one-way hashes, never in plaintext (D08 Section 3)."""
        from django.contrib.auth.hashers import check_password

        phone = "01711666002"
        challenge, raw_code = create_otp_challenge(phone_number=phone, purpose=OTPPurpose.LOGIN)

        db_challenge = OTPChallenge.objects.get(id=challenge.id)
        assert db_challenge.otp_hash != raw_code
        assert raw_code not in db_challenge.otp_hash
        assert "$" in db_challenge.otp_hash
        assert any(db_challenge.otp_hash.startswith(algo) for algo in ("pbkdf2_", "argon2", "md5$"))
        assert check_password(raw_code, db_challenge.otp_hash) is True
        assert check_password("000000", db_challenge.otp_hash) is False


@pytest.mark.django_db
class TestAPIResponseCredentialAbsence:
    def test_user_serializers_strictly_exclude_pin_and_password(self, multi_tenant_env):
        env = multi_tenant_env
        user = env.head_teacher_a

        serializer = UserSerializer(user)
        assert "password" not in serializer.data
        assert "pin" not in serializer.data
        assert "otp" not in serializer.data

    def test_auth_endpoints_never_return_credentials(self, multi_tenant_env):
        """Login and me responses contain tokens and user details, but zero passwords/PINs."""
        client = APIClient()

        # Login
        res_login = client.post(
            "/api/v1/auth/login/",
            data={"phone_number": "01711100001", "pin": "5829"},
            format="json",
        )
        assert res_login.status_code == status.HTTP_200_OK
        data = res_login.data
        assert "access_token" in data
        assert "refresh_token" in data
        assert "pin" not in data
        assert "password" not in data
        if "user" in data:
            assert "pin" not in data["user"]
            assert "password" not in data["user"]

        # Me endpoint
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access_token']}")
        res_me = client.get("/api/v1/auth/me/")
        assert res_me.status_code == status.HTTP_200_OK
        assert "pin" not in res_me.data
        assert "password" not in res_me.data


class TestLoggingRedaction:
    def test_log_events_strictly_omit_plaintext_pin_and_otp(self):
        """Event logging functions must never include plaintext secrets in log messages or extras."""
        # 1. PIN change event
        with patch("apps.users.events.logger.info") as mock_info:
            dummy_user = User(id=1, phone_number="+8801711000000")
            log_pin_changed(dummy_user, actor=dummy_user)

            mock_info.assert_called_once()
            args, kwargs = mock_info.call_args
            msg = str(args) + str(kwargs)
            assert "pin" not in kwargs.get("extra", {}).get("data", {})
            assert "password" not in msg.lower()

        # 2. OTP request event
        with patch("apps.users.events.logger.info") as mock_otp_info:
            challenge = OTPChallenge(
                id="c4659df7-eb7e-4176-ad8d-e2c40df86846",
                phone_number="+8801711000000",
                purpose=OTPPurpose.LOGIN,
            )
            log_otp_requested(challenge)

            mock_otp_info.assert_called_once()
            args, kwargs = mock_otp_info.call_args
            extra = kwargs.get("extra", {})
            assert "otp_code" not in extra
            assert "otp_hash" not in extra
            assert "secret" not in extra

    def test_sensitive_data_filter_redacts_credentials(self):
        """Logging SensitiveDataFilter scrubs passwords, Bearer tokens, and DB connection strings."""
        redaction_filter = SensitiveDataFilter()

        # Record with sensitive password and token
        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=10,
            msg="User login attempt password='super_secret_pin' and token=eyJhbGciOiJIUzI1Ni...",
            args=(),
            exc_info=None,
        )
        redaction_filter.filter(record)
        assert "super_secret_pin" not in record.msg
        assert "[REDACTED]" in record.msg

        # Record with Bearer token
        record_bearer = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=20,
            msg="Sending request with Authorization: Bearer secret_jwt_token_here",
            args=(),
            exc_info=None,
        )
        redaction_filter.filter(record_bearer)
        assert "secret_jwt_token_here" not in record_bearer.msg
        assert "Bearer [REDACTED]" in record_bearer.msg

        # Record with database connection string
        record_db = logging.LogRecord(
            name="test",
            level=logging.ERROR,
            pathname=__file__,
            lineno=30,
            msg="Database error connecting to postgresql://amar_user:db_secret_pass@db.internal:5432/amar_school",
            args=(),
            exc_info=None,
        )
        redaction_filter.filter(record_db)
        assert "db_secret_pass" not in record_db.msg
        assert "postgres://amar_user:[REDACTED]@db.internal:5432/amar_school" in record_db.msg
