"""Comprehensive unit and security tests for OTP challenge lifecycle (AUTH-002, AUTH-003, AUTH-005, DEC-07)."""

import logging
from datetime import timedelta
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone

from apps.common.notifications.mock import MockSMSProvider
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import OTPChallenge, OTPPurpose, OTPStatus
from apps.users.services import (
    consume_verification_token,
    create_otp_challenge,
    verify_otp_challenge,
)


class OTPChallengeLifecycleTests(TestCase):
    """Test OTP creation, delivery, verification, attempt limiting, and expiration."""

    def setUp(self):
        MockSMSProvider.clear()
        self.phone = "01712345678"
        self.normalized_phone = "+8801712345678"
        self.institution = Institution.objects.create(
            name="Test School",
            code="test-school-otp",
            institution_type=InstitutionType.SCHOOL,
        )

    def tearDown(self):
        MockSMSProvider.clear()

    def test_create_otp_challenge_generates_valid_challenge(self):
        """OTP generation creates a valid challenge and sends SMS via mock provider."""
        challenge, raw_code = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
            institution=self.institution,
        )

        self.assertIsInstance(challenge, OTPChallenge)
        self.assertEqual(challenge.phone_number, self.normalized_phone)
        self.assertEqual(challenge.purpose, OTPPurpose.REGISTRATION)
        self.assertEqual(challenge.status, OTPStatus.PENDING)
        self.assertEqual(challenge.attempts, 0)
        self.assertEqual(challenge.max_attempts, 5)
        self.assertTrue(challenge.expires_at > timezone.now())
        self.assertTrue(challenge.resend_available_at > timezone.now())

        # Verify raw code is 6 numeric digits
        self.assertTrue(raw_code.isdigit())
        self.assertEqual(len(raw_code), 6)

        # Invariant: Plaintext OTP is NEVER stored in database
        self.assertNotEqual(challenge.otp_hash, raw_code)
        self.assertTrue(challenge.otp_hash.startswith("pbkdf2_") or "$" in challenge.otp_hash)

        # Verify SMS delivery
        outbox = MockSMSProvider.get_outbox()
        self.assertEqual(len(outbox), 1)
        self.assertEqual(outbox[0]["recipient"], self.normalized_phone)
        self.assertIn(raw_code, outbox[0]["message_text"])

    def test_resend_cooldown_prevents_rapid_requests(self):
        """Requesting OTP before cooldown expiration raises ValidationError."""
        create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )

        # Immediate second request should be rejected by cooldown
        with self.assertRaises(ValidationError) as ctx:
            create_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
            )
        self.assertIn("Please wait", str(ctx.exception))

    def test_resend_after_cooldown_invalidates_prior_pending_challenge(self):
        """New OTP challenge invalidates any prior pending challenges for the same phone/purpose."""
        c1, _ = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )
        # Advance time past cooldown
        c1.resend_available_at = timezone.now() - timedelta(seconds=1)
        c1.save(update_fields=["resend_available_at"])

        c2, _ = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )

        c1.refresh_from_db()
        self.assertEqual(c1.status, OTPStatus.INVALIDATED)
        self.assertEqual(c2.status, OTPStatus.PENDING)

    def test_successful_otp_verification(self):
        """Correct OTP code marks challenge VERIFIED and returns verification token."""
        challenge, raw_code = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )

        verified_challenge, token = verify_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
            otp_code=raw_code,
            challenge_id=str(challenge.id),
        )

        self.assertEqual(verified_challenge.id, challenge.id)
        self.assertEqual(verified_challenge.status, OTPStatus.VERIFIED)
        self.assertIsNotNone(verified_challenge.verified_at)
        self.assertEqual(verified_challenge.verification_token, token)
        self.assertTrue(len(token) >= 32)
        self.assertEqual(verified_challenge.attempts, 1)

    def test_consume_verification_token_single_use(self):
        """Verification token is single-use and prevented from replay attack."""
        challenge, raw_code = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )
        _, token = verify_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
            otp_code=raw_code,
        )

        # First consumption succeeds
        consumed = consume_verification_token(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
            verification_token=token,
        )
        self.assertEqual(consumed.id, challenge.id)
        self.assertEqual(consumed.status, OTPStatus.INVALIDATED)
        self.assertEqual(consumed.verification_token, "")

        # Second consumption fails (Replay attack prevention)
        with self.assertRaises(ValidationError) as ctx:
            consume_verification_token(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
                verification_token=token,
            )
        self.assertIn("Invalid or expired verification token", str(ctx.exception))

    def test_replay_attack_prevention_on_verify(self):
        """Attempting to verify an already verified challenge raises ValidationError."""
        challenge, raw_code = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )
        verify_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
            otp_code=raw_code,
        )

        # Re-submitting the same code fails
        with self.assertRaises(ValidationError) as ctx:
            verify_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
                otp_code=raw_code,
            )
        self.assertIn("already been used", str(ctx.exception))

    def test_expired_otp_challenge_fails_verification(self):
        """OTP submitted after expiry time fails and marks challenge EXPIRED."""
        challenge, raw_code = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )
        # Advance time past expires_at
        challenge.expires_at = timezone.now() - timedelta(minutes=1)
        challenge.save(update_fields=["expires_at"])

        with self.assertRaises(ValidationError) as ctx:
            verify_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
                otp_code=raw_code,
            )
        self.assertIn("expired", str(ctx.exception))

        challenge.refresh_from_db()
        self.assertEqual(challenge.status, OTPStatus.EXPIRED)

    def test_brute_force_lockout_after_max_attempts(self):
        """Entering incorrect codes increments attempts and locks out at max_attempts."""
        challenge, raw_code = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )

        # Attempts 1 to 4 should fail with remaining count
        for i in range(1, 5):
            with self.assertRaises(ValidationError) as ctx:
                verify_otp_challenge(
                    phone_number=self.phone,
                    purpose=OTPPurpose.REGISTRATION,
                    otp_code="000000",
                )
            remaining = 5 - i
            self.assertIn(f"{remaining} attempt(s) remaining", str(ctx.exception))

        # 5th attempt locks the challenge
        with self.assertRaises(ValidationError) as ctx:
            verify_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
                otp_code="000000",
            )
        self.assertIn("Maximum attempts reached", str(ctx.exception))

        challenge.refresh_from_db()
        self.assertEqual(challenge.status, OTPStatus.FAILED_MAX_ATTEMPTS)
        self.assertEqual(challenge.attempts, 5)

        # 6th attempt with the CORRECT code is blocked due to lockout
        with self.assertRaises(ValidationError) as ctx:
            verify_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
                otp_code=raw_code,
            )
        self.assertIn("Maximum verification attempts exceeded", str(ctx.exception))

    def test_purpose_binding_enforcement(self):
        """An OTP requested for REGISTRATION cannot be verified or used for PIN_RESET."""
        challenge, raw_code = create_otp_challenge(
            phone_number=self.phone,
            purpose=OTPPurpose.REGISTRATION,
        )

        with self.assertRaises(ValidationError) as ctx:
            verify_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.PIN_RESET,
                otp_code=raw_code,
            )
        self.assertIn("No verification challenge found", str(ctx.exception))

    def test_sms_delivery_failure_handling(self):
        """When SMS provider fails, challenge is invalidated and ValidationError raised."""
        with patch(
            "apps.common.notifications.services.get_sms_provider",
            return_value=MockSMSProvider(simulate_failure=True),
        ):
            with self.assertRaises(ValidationError) as ctx:
                create_otp_challenge(
                    phone_number=self.phone,
                    purpose=OTPPurpose.REGISTRATION,
                )
            self.assertIn("Failed to deliver SMS", str(ctx.exception))

        # Ensure no pending challenge exists
        self.assertFalse(
            OTPChallenge.objects.filter(
                phone_number=self.normalized_phone,
                status=OTPStatus.PENDING,
            ).exists()
        )

    def test_zero_plaintext_logging(self):
        """Ensure OTP code is never logged in audit log or application logs."""
        with self.assertLogs("apps.users.audit", level=logging.INFO) as log:
            challenge, raw_code = create_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
            )
            verify_otp_challenge(
                phone_number=self.phone,
                purpose=OTPPurpose.REGISTRATION,
                otp_code=raw_code,
            )

        # None of the log messages must contain the raw OTP code
        for message in log.output:
            self.assertNotIn(f"code={raw_code}", message)
            self.assertNotIn(f"'{raw_code}'", message)
            self.assertNotIn(f'"{raw_code}"', message)

    def test_invalid_phone_number_rejected(self):
        """Invalid phone numbers are rejected on OTP challenge creation."""
        with self.assertRaises(ValidationError):
            create_otp_challenge(phone_number="not-a-number", purpose=OTPPurpose.REGISTRATION)

    def test_invalid_otp_code_format_rejected(self):
        """Non-numeric or non-6-digit OTP codes are rejected before verification."""
        create_otp_challenge(phone_number=self.phone, purpose=OTPPurpose.REGISTRATION)

        with self.assertRaises(ValidationError) as ctx:
            verify_otp_challenge(
                phone_number=self.phone, purpose=OTPPurpose.REGISTRATION, otp_code="123"
            )
        self.assertIn("6-digit number", str(ctx.exception))

        with self.assertRaises(ValidationError) as ctx:
            verify_otp_challenge(
                phone_number=self.phone, purpose=OTPPurpose.REGISTRATION, otp_code="abcdef"
            )
        self.assertIn("6-digit number", str(ctx.exception))
