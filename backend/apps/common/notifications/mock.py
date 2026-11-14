"""Zero-cost local mock implementations for SMS, Email, and Push notifications."""

import logging
import uuid
from typing import Any, Dict, List, Optional
from django.core.mail import send_mail
from django.utils import timezone

from .interface import (
    BaseEmailProvider,
    BasePushProvider,
    BaseSMSProvider,
    SMSDeliveryResult,
)

logger = logging.getLogger(__name__)

# In-memory storage for inspecting sent messages during development and tests
_MOCK_SMS_OUTBOX: List[Dict[str, Any]] = []
_MOCK_PUSH_OUTBOX: List[Dict[str, Any]] = []


class MockSMSProvider(BaseSMSProvider):
    """Zero-cost local SMS provider for development and testing."""

    def __init__(self, simulate_failure: bool = False):
        self.simulate_failure = simulate_failure

    def send_sms(
        self,
        recipient: str,
        message_text: str,
        institution_id: int,
        sender_id: Optional[str] = None,
    ) -> SMSDeliveryResult:
        message_id = f"mock_sms_{uuid.uuid4().hex[:12]}"
        now = timezone.now()

        if self.simulate_failure:
            res = SMSDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="mock",
                error_message="Simulated mock gateway failure",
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
            }
            _MOCK_SMS_OUTBOX.append(record)
            logger.info(
                "[MOCK SMS] To: %s | Inst: %s | Text: '%s'",
                recipient,
                institution_id,
                message_text,
            )
            res = SMSDeliveryResult(
                success=True,
                message_id=message_id,
                status="DELIVERED",
                provider="mock",
                raw_response={"timestamp": now.isoformat(), "parts": 1},
            )
        return res

    def send_bulk_sms(
        self,
        recipients: List[str],
        message_text: str,
        institution_id: int,
        sender_id: Optional[str] = None,
    ) -> List[SMSDeliveryResult]:
        return [
            self.send_sms(recipient, message_text, institution_id, sender_id)
            for recipient in recipients
        ]

    @staticmethod
    def get_outbox(institution_id: Optional[int] = None) -> List[Dict[str, Any]]:
        """Retrieve sent mock SMS records, optionally filtered by institution."""
        if institution_id is not None:
            return [m for m in _MOCK_SMS_OUTBOX if m["institution_id"] == institution_id]
        return list(_MOCK_SMS_OUTBOX)

    @staticmethod
    def clear():
        """Clear recorded outbox messages."""
        _MOCK_SMS_OUTBOX.clear()


class MockEmailProvider(BaseEmailProvider):
    """Zero-cost local email provider utilizing Django mail backends."""

    def send_email(
        self,
        to_email: str,
        subject: str,
        body: str,
        html_body: Optional[str] = None,
    ) -> bool:
        try:
            send_mail(
                subject=subject,
                message=body,
                from_email=None,
                recipient_list=[to_email],
                html_message=html_body,
                fail_silently=False,
            )
            return True
        except Exception as exc:
            logger.error("Mock email sending failed: %s", exc)
            return False


class MockPushProvider(BasePushProvider):
    """Zero-cost local push notification provider."""

    def send_push(
        self,
        device_tokens: List[str],
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> bool:
        record = {
            "id": f"mock_push_{uuid.uuid4().hex[:12]}",
            "tokens": device_tokens,
            "title": title,
            "body": body,
            "data": data or {},
            "sent_at": timezone.now().isoformat(),
        }
        _MOCK_PUSH_OUTBOX.append(record)
        logger.info("[MOCK PUSH] Sent to %d devices: '%s' - '%s'", len(device_tokens), title, body)
        return True

    @staticmethod
    def get_outbox() -> List[Dict[str, Any]]:
        return list(_MOCK_PUSH_OUTBOX)

    @staticmethod
    def clear():
        _MOCK_PUSH_OUTBOX.clear()
