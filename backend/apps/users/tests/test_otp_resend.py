"""Resendable OTP, send-attempt limits, and delivery status tests."""

from __future__ import annotations

import re
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.notifications.interface import SMSDeliveryResult
from apps.common.notifications.mock import MockSMSProvider
from apps.users.models import OTPChallenge, OTPPurpose

OTP_CODE_RE = re.compile(r"OTP is (\d{6})")


def _codes() -> list[str]:
    return [
        OTP_CODE_RE.search(entry["message_text"]).group(1) for entry in MockSMSProvider.get_outbox()
    ]


def _request(client: APIClient, phone: str, **extra):
    payload = {"phone_number": phone, "purpose": OTPPurpose.REGISTRATION, **extra}
    return client.post("/api/v1/auth/otp/request/", data=payload, format="json")


def _expire_cooldown(challenge_id: str) -> OTPChallenge:
    challenge = OTPChallenge.objects.get(id=challenge_id)
    challenge.resend_available_at = timezone.now() - timedelta(seconds=1)
    challenge.save(update_fields=["resend_available_at"])
    return challenge


@pytest.mark.django_db
class TestOTPResendFlow:
    def setup_method(self):
        MockSMSProvider.clear()
        self.client = APIClient()

    def teardown_method(self):
        MockSMSProvider.clear()

    def test_resend_after_cooldown_reuses_same_code(self):
        phone = "01911110001"
        first = _request(self.client, phone)
        assert first.status_code == status.HTTP_200_OK
        first_code = _codes()[0]

        _expire_cooldown(first.data["data"]["challenge_id"])

        second = _request(self.client, phone)
        assert second.status_code == status.HTTP_200_OK
        data = second.data["data"]
        assert data["challenge_id"] == first.data["data"]["challenge_id"]
        assert data["reused"] is True
        assert data["dispatched"] is True
        assert len(MockSMSProvider.get_outbox()) == 2
        assert _codes()[1] == first_code

    def test_three_sends_then_attempts_exhausted(self):
        phone = "01911110002"
        first = _request(self.client, phone)
        challenge_id = first.data["data"]["challenge_id"]

        for _ in range(2):
            _expire_cooldown(challenge_id)
            res = _request(self.client, phone)
            assert res.data["data"]["dispatched"] is True
            assert res.data["data"]["challenge_id"] == challenge_id

        _expire_cooldown(challenge_id)
        fourth = _request(self.client, phone)
        data = fourth.data["data"]
        assert fourth.status_code == status.HTTP_200_OK
        assert data["attempts_exhausted"] is True
        assert data["dispatched"] is False
        assert data["send_attempts"] == 3
        assert len(MockSMSProvider.get_outbox()) == 3

    def test_otp_dispatch_is_recorded_in_sms_ledger(self):
        phone = "01911110003"
        res = _request(self.client, phone)
        challenge = OTPChallenge.objects.get(id=res.data["data"]["challenge_id"])

        assert challenge.last_sms_message_id is not None
        sms = challenge.last_sms_message
        assert sms.purpose == "OTP"
        assert sms.institution_id is None
        assert sms.provider == "mock"
        assert "******" in sms.message_text
        assert _codes()[0] not in sms.message_text

    def test_status_endpoint_reports_countdown_and_delivery(self):
        phone = "01911110004"
        res = _request(self.client, phone)
        challenge_id = res.data["data"]["challenge_id"]

        status_res = self.client.get(
            "/api/v1/auth/otp/status/",
            {"challenge_id": challenge_id, "phone_number": phone},
        )
        assert status_res.status_code == status.HTTP_200_OK
        data = status_res.data["data"]
        assert data["challenge_status"] == "PENDING"
        assert data["send_attempts"] == 1
        assert data["max_send_attempts"] == 3
        assert data["expires_in_seconds"] > 0
        assert data["cooldown_remaining_seconds"] > 0
        # Mock provider confirms delivery immediately.
        assert data["delivery_state"] == "DELIVERED"
        assert data["delivery"]["state"] == "DELIVERED"

    def test_queued_provider_is_submitted_then_unconfirmed(self, monkeypatch):
        """A gateway that only queues a message must not be reported as delivered."""

        class QueuedProvider(MockSMSProvider):
            def send_sms(
                self, recipient, message_text, institution_id=None, sender_id=None, metadata=None
            ):
                return SMSDeliveryResult(
                    success=True,
                    message_id="queued-1",
                    status="QUEUED",
                    provider="queued",
                    parts_count=1,
                )

        monkeypatch.setattr(
            "apps.common.notifications.services.get_sms_provider",
            lambda: QueuedProvider(),
        )

        phone = "01911110005"
        res = _request(self.client, phone)
        challenge_id = res.data["data"]["challenge_id"]

        status_res = self.client.get(
            "/api/v1/auth/otp/status/",
            {"challenge_id": challenge_id, "phone_number": phone},
        )
        assert status_res.data["data"]["delivery_state"] == "SUBMITTED"

        challenge = OTPChallenge.objects.get(id=challenge_id)
        sms = challenge.last_sms_message
        sms.sent_at = timezone.now() - timedelta(seconds=200)
        sms.save(update_fields=["sent_at"])
        challenge.last_dispatch_at = sms.sent_at
        challenge.save(update_fields=["last_dispatch_at"])

        stale_res = self.client.get(
            "/api/v1/auth/otp/status/",
            {"challenge_id": challenge_id, "phone_number": phone},
        )
        assert stale_res.data["data"]["delivery_state"] == "UNCONFIRMED"

    def test_successful_verification_confirms_delivery(self):
        phone = "01911110006"
        res = _request(self.client, phone)
        challenge_id = res.data["data"]["challenge_id"]
        code = _codes()[0]

        verify_res = self.client.post(
            "/api/v1/auth/otp/verify/",
            {
                "phone_number": phone,
                "purpose": OTPPurpose.REGISTRATION,
                "otp_code": code,
                "challenge_id": challenge_id,
            },
            format="json",
        )
        assert verify_res.status_code == status.HTTP_200_OK

        status_res = self.client.get(
            "/api/v1/auth/otp/status/",
            {"challenge_id": challenge_id, "phone_number": phone},
        )
        data = status_res.data["data"]
        assert data["challenge_status"] == "VERIFIED"
        assert data["delivery_state"] == "DELIVERED"
        assert data["confirmed_by"] == "user_verification"
