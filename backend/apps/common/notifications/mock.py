"""Zero-cost local mock implementations for SMS, Email, and Push notifications."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from django.core.mail import send_mail
from django.utils import timezone

from .encoding import calculate_sms_parts
from .interface import (
    BaseEmailProvider,
    BasePushProvider,
    BaseSMSProvider,
    EmailDeliveryResult,
    PushDeliveryResult,
    SMSDeliveryResult,
)

logger = logging.getLogger(__name__)

# In-memory storage for inspecting sent messages during development and tests
_MOCK_SMS_OUTBOX: list[dict[str, Any]] = []
_MOCK_EMAIL_OUTBOX: list[dict[str, Any]] = []
_MOCK_PUSH_OUTBOX: list[dict[str, Any]] = []


class MockSMSProvider(BaseSMSProvider):
    """Zero-cost local SMS provider for development and testing."""

    def __init__(
        self,
        simulate_failure: bool = False,
        simulate_rejected: bool = False,
        error_code: str | None = None,
        error_message: str | None = None,
    ):
        self.simulate_failure = simulate_failure
        self.simulate_rejected = simulate_rejected
        self.error_code = error_code
        self.error_message = error_message

    def send_sms(
        self,
        recipient: str,
        message_text: str,
        institution_id: int | None = None,
        sender_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> SMSDeliveryResult:
        message_id = f"mock_sms_{uuid.uuid4().hex[:12]}"
        now = timezone.now()
        parts, encoding, effective_len = calculate_sms_parts(message_text)

        if self.simulate_failure:
            res = SMSDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="mock",
                error_code=self.error_code or "MOCK_NET_ERROR",
                error_message=self.error_message or "Simulated mock gateway failure",
                parts_count=parts,
            )
        elif self.simulate_rejected:
            res = SMSDeliveryResult(
                success=False,
                message_id=message_id,
                status="REJECTED",
                provider="mock",
                error_code=self.error_code or "DND_REJECTED",
                error_message=self.error_message or "Recipient on Do Not Disturb register",
                parts_count=parts,
            )
        else:
            record = {
                "id": message_id,
                "recipient": recipient,
                "message_text": message_text,
                "institution_id": institution_id,
                "sender_id": sender_id or "AMAR_SCHOOL",
                "sent_at": now.isoformat(),
                "status": "DELIVERED",
                "parts": parts,
                "encoding": encoding,
                "metadata": metadata or {},
            }
            _MOCK_SMS_OUTBOX.append(record)
            logger.info(
                "[MOCK SMS] To: %s | Inst: %s | Parts: %d (%s) | Text: '%s'",
                recipient,
                institution_id,
                parts,
                encoding,
                message_text,
            )
            res = SMSDeliveryResult(
                success=True,
                message_id=message_id,
                status="DELIVERED",
                provider="mock",
                parts_count=parts,
                cost_estimate=parts * 0.35,  # Approx BDT 0.35 per SMS part
                raw_response={
                    "timestamp": now.isoformat(),
                    "parts": parts,
                    "encoding": encoding,
                    "effective_length": effective_len,
                },
            )
        return res

    def send_bulk_sms(
        self,
        recipients: list[str],
        message_text: str,
        institution_id: int | None = None,
        sender_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> list[SMSDeliveryResult]:
        return [
            self.send_sms(recipient, message_text, institution_id, sender_id, metadata=metadata)
            for recipient in recipients
        ]

    @staticmethod
    def get_outbox(institution_id: int | None = None) -> list[dict[str, Any]]:
        """Retrieve sent mock SMS records, optionally filtered by institution."""
        if institution_id is not None:
            return [m for m in _MOCK_SMS_OUTBOX if m["institution_id"] == institution_id]
        return list(_MOCK_SMS_OUTBOX)

    @staticmethod
    def clear():
        """Clear recorded outbox messages."""
        _MOCK_SMS_OUTBOX.clear()


class MockEmailProvider(BaseEmailProvider):
    """Zero-cost local email provider utilizing Django mail backends and local outbox."""

    def __init__(
        self,
        simulate_failure: bool = False,
        error_code: str | None = None,
        error_message: str | None = None,
    ):
        self.simulate_failure = simulate_failure
        self.error_code = error_code
        self.error_message = error_message

    def send_email(
        self,
        to_email: str,
        subject: str,
        body: str,
        html_body: str | None = None,
        institution_id: int | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> EmailDeliveryResult:
        message_id = f"mock_email_{uuid.uuid4().hex[:12]}"
        now = timezone.now()

        if self.simulate_failure:
            return EmailDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="mock",
                error_code=self.error_code or "MOCK_SMTP_ERROR",
                error_message=self.error_message or "Simulated mock email failure",
            )

        try:
            send_mail(
                subject=subject,
                message=body,
                from_email=None,
                recipient_list=[to_email],
                html_message=html_body,
                fail_silently=False,
            )
            record = {
                "id": message_id,
                "to_email": to_email,
                "subject": subject,
                "body": body,
                "html_body": html_body,
                "institution_id": institution_id,
                "sent_at": now.isoformat(),
                "metadata": metadata or {},
            }
            _MOCK_EMAIL_OUTBOX.append(record)
            logger.info("[MOCK EMAIL] To: %s | Subject: '%s'", to_email, subject)
            return EmailDeliveryResult(
                success=True,
                message_id=message_id,
                status="DELIVERED",
                provider="mock",
                raw_response={"sent_at": now.isoformat()},
            )
        except Exception as exc:
            logger.error("Mock email sending failed: %s", exc)
            return EmailDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="mock",
                error_code="SMTP_SEND_FAILED",
                error_message=str(exc),
            )

    @staticmethod
    def get_outbox(institution_id: int | None = None) -> list[dict[str, Any]]:
        """Retrieve sent mock email records, optionally filtered by institution."""
        if institution_id is not None:
            return [m for m in _MOCK_EMAIL_OUTBOX if m.get("institution_id") == institution_id]
        return list(_MOCK_EMAIL_OUTBOX)

    @staticmethod
    def clear():
        """Clear recorded outbox emails."""
        _MOCK_EMAIL_OUTBOX.clear()


class MockPushProvider(BasePushProvider):
    """Zero-cost local push notification provider."""

    def __init__(
        self,
        simulate_failure: bool = False,
        error_code: str | None = None,
        error_message: str | None = None,
    ):
        self.simulate_failure = simulate_failure
        self.error_code = error_code
        self.error_message = error_message

    def send_push(
        self,
        device_tokens: list[str],
        title: str,
        body: str,
        data: dict[str, Any] | None = None,
        institution_id: int | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> PushDeliveryResult:
        message_id = f"mock_push_{uuid.uuid4().hex[:12]}"
        now = timezone.now()

        if self.simulate_failure:
            return PushDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="mock",
                delivered_count=0,
                failed_count=len(device_tokens),
                failed_tokens=list(device_tokens),
                error_code=self.error_code or "MOCK_PUSH_GATEWAY_ERROR",
                error_message=self.error_message or "Simulated mock push gateway failure",
            )

        record = {
            "id": message_id,
            "tokens": device_tokens,
            "title": title,
            "body": body,
            "data": data or {},
            "institution_id": institution_id,
            "sent_at": now.isoformat(),
            "metadata": metadata or {},
        }
        _MOCK_PUSH_OUTBOX.append(record)
        logger.info(
            "[MOCK PUSH] Sent to %d devices: '%s' - '%s'",
            len(device_tokens),
            title,
            body,
        )
        return PushDeliveryResult(
            success=True,
            message_id=message_id,
            status="DELIVERED",
            provider="mock",
            delivered_count=len(device_tokens),
            failed_count=0,
            raw_response={"sent_at": now.isoformat(), "device_count": len(device_tokens)},
        )

    @staticmethod
    def get_outbox(institution_id: int | None = None) -> list[dict[str, Any]]:
        """Retrieve sent mock push records, optionally filtered by institution."""
        if institution_id is not None:
            return [m for m in _MOCK_PUSH_OUTBOX if m.get("institution_id") == institution_id]
        return list(_MOCK_PUSH_OUTBOX)

    @staticmethod
    def clear():
        """Clear recorded outbox pushes."""
        _MOCK_PUSH_OUTBOX.clear()
