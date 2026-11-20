"""MuthoSMS HTTP provider adapter (OCE-55 provider integration).

Security invariants:
- The configured API URL may contain credentials and is never logged or returned.
- Provider exception text is never returned to callers.
- Only a normalized Bangladesh number and the message are sent.
"""

from __future__ import annotations

import re
import uuid

import requests
from django.conf import settings

from apps.users.validators import normalize_phone_number

from .encoding import calculate_sms_parts
from .interface import BaseSMSProvider, SMSDeliveryResult

_BD_NUMBER_RE = re.compile(r"^8801[3-9]\d{8}$")


class MuthoSMSProvider(BaseSMSProvider):
    """MuthoSMS GET adapter using the existing normalized result contract."""

    def _normalize_recipient(self, recipient: str) -> str:
        normalized = normalize_phone_number(recipient)
        digits = normalized.lstrip("+")
        if not _BD_NUMBER_RE.match(digits):
            raise ValueError("Invalid recipient number.")
        return digits

    def send_sms(
        self,
        recipient: str,
        message_text: str,
        institution_id: int | None = None,
        sender_id: str | None = None,
        metadata: dict | None = None,
    ) -> SMSDeliveryResult:
        message_id = f"muthosms_{uuid.uuid4().hex[:12]}"
        parts, _encoding, _length = calculate_sms_parts(message_text)

        api_url = getattr(settings, "MUTHOSMS_API_URL", "") or ""
        if not api_url:
            return SMSDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="muthosms",
                error_code="MUTHOSMS_NOT_CONFIGURED",
                error_message="SMS provider is not configured.",
                parts_count=parts,
            )

        try:
            tono = self._normalize_recipient(recipient)
        except Exception:
            return SMSDeliveryResult(
                success=False,
                message_id=message_id,
                status="REJECTED",
                provider="muthosms",
                error_code="INVALID_PHONE_NUMBER",
                error_message="Recipient number is not a valid Bangladeshi mobile number.",
                parts_count=parts,
            )

        try:
            response = requests.get(
                api_url,
                params={"tono": tono, "smsbody": message_text, "ismask": "no"},
                timeout=10,
            )
            response.raise_for_status()
            payload = response.json()
        except requests.Timeout:
            return self._failure(message_id, parts, "MUTHOSMS_TIMEOUT", "SMS provider timed out.")
        except requests.RequestException:
            return self._failure(
                message_id, parts, "MUTHOSMS_HTTP_ERROR", "SMS provider request failed."
            )
        except (ValueError, TypeError):
            return self._failure(
                message_id, parts, "MUTHOSMS_INVALID_RESPONSE", "SMS provider response was invalid."
            )

        result = payload.get("result") if isinstance(payload, dict) else None
        if result != "Success":
            return self._failure(
                message_id,
                parts,
                "MUTHOSMS_REJECTED",
                "SMS provider rejected the message.",
            )

        return SMSDeliveryResult(
            success=True,
            message_id=message_id,
            status="DELIVERED",
            provider="muthosms",
            raw_response={"result": "Success"},
            parts_count=parts,
            cost_estimate=None,
        )

    def send_bulk_sms(
        self,
        recipients: list[str],
        message_text: str,
        institution_id: int | None = None,
        sender_id: str | None = None,
        metadata: dict | None = None,
    ) -> list[SMSDeliveryResult]:
        return [
            self.send_sms(recipient, message_text, institution_id, sender_id, metadata=metadata)
            for recipient in recipients
        ]

    @staticmethod
    def _failure(message_id: str, parts: int, code: str, message: str) -> SMSDeliveryResult:
        return SMSDeliveryResult(
            success=False,
            message_id=message_id,
            status="FAILED",
            provider="muthosms",
            error_code=code,
            error_message=message,
            parts_count=parts,
        )
