"""BulkSMSBD HTTP provider adapter.

Security invariants:
- The API key is read from settings and is never logged or returned to callers.
- Provider exception text is never returned to callers.
- Only a normalized Bangladesh number and the message are sent.
- The account-level approved Sender ID from settings is authoritative; the
  per-message ``sender_id`` argument is an internal tenant label and is not sent
  to BulkSMSBD (an unapproved value would fail with code ``1002``).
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

_SUCCESS_CODE = "202"

# response_code -> (normalized status, safe caller-facing message)
_ERROR_MESSAGES: dict[str, tuple[str, str]] = {
    "1001": ("REJECTED", "Recipient number was rejected by the SMS provider."),
    "1002": ("FAILED", "SMS sender ID is invalid or disabled."),
    "1003": ("FAILED", "SMS provider rejected the request because required fields were missing."),
    "1005": ("FAILED", "SMS provider encountered an internal error."),
    "1006": ("FAILED", "SMS provider balance validity is not available."),
    "1007": ("FAILED", "SMS provider balance is insufficient."),
    "1011": ("FAILED", "SMS provider account was not found."),
    "1012": ("REJECTED", "SMS provider requires Bengali content for this sender ID."),
    "1013": ("FAILED", "SMS sender ID is not linked to this API key."),
    "1014": ("FAILED", "SMS sender type is not configured for this API key."),
    "1015": ("FAILED", "SMS sender ID has no valid gateway."),
    "1016": ("FAILED", "SMS sender price information is missing."),
    "1031": ("FAILED", "SMS provider account is not verified."),
    "1032": ("FAILED", "Server IP is not whitelisted with the SMS provider."),
}


class BulkSMSBDProvider(BaseSMSProvider):
    """BulkSMSBD POST adapter using the normalized SMS result contract."""

    provider_name = "bulksmsbd"

    def _normalize_recipient(self, recipient: str) -> str:
        normalized = normalize_phone_number(recipient)
        digits = normalized.lstrip("+")
        if not _BD_NUMBER_RE.match(digits):
            raise ValueError("Invalid recipient number.")
        return digits

    @staticmethod
    def _configuration() -> tuple[str, str, str, str, int] | None:
        """Return (api_key, sender_id, api_url, sms_type, timeout) or None."""
        api_key = (getattr(settings, "BULKSMSBD_API_KEY", "") or "").strip()
        sender_id = (getattr(settings, "BULKSMSBD_SENDER_ID", "") or "").strip()
        api_url = (getattr(settings, "BULKSMSBD_API_URL", "") or "").strip()
        sms_type = (getattr(settings, "BULKSMSBD_TYPE", "") or "text").strip() or "text"
        try:
            timeout = int(getattr(settings, "BULKSMSBD_TIMEOUT", 10) or 10)
        except (TypeError, ValueError):
            timeout = 10

        if not api_key or not sender_id or not api_url:
            return None
        return api_key, sender_id, api_url, sms_type, timeout

    def send_sms(
        self,
        recipient: str,
        message_text: str,
        institution_id: int | None = None,
        sender_id: str | None = None,
        metadata: dict | None = None,
    ) -> SMSDeliveryResult:
        message_id = f"bulksmsbd_{uuid.uuid4().hex[:12]}"
        parts, _encoding, _length = calculate_sms_parts(message_text)

        configuration = self._configuration()
        if configuration is None:
            return self._failure(
                message_id,
                parts,
                "BULKSMSBD_NOT_CONFIGURED",
                "SMS provider is not configured.",
            )

        api_key, configured_sender_id, api_url, sms_type, timeout = configuration

        try:
            number = self._normalize_recipient(recipient)
        except Exception:
            return SMSDeliveryResult(
                success=False,
                message_id=message_id,
                status="REJECTED",
                provider=self.provider_name,
                error_code="INVALID_PHONE_NUMBER",
                error_message="Recipient number is not a valid Bangladeshi mobile number.",
                parts_count=parts,
            )

        payload = {
            "api_key": api_key,
            "type": sms_type,
            "number": number,
            "senderid": configured_sender_id,
            "message": message_text,
        }

        try:
            response = requests.post(api_url, data=payload, timeout=timeout)
            response.raise_for_status()
            body = response.json()
        except requests.Timeout:
            return self._failure(message_id, parts, "BULKSMSBD_TIMEOUT", "SMS provider timed out.")
        except requests.RequestException:
            return self._failure(
                message_id, parts, "BULKSMSBD_HTTP_ERROR", "SMS provider request failed."
            )
        except (ValueError, TypeError):
            return self._failure(
                message_id,
                parts,
                "BULKSMSBD_INVALID_RESPONSE",
                "SMS provider response was invalid.",
            )

        if not isinstance(body, dict):
            return self._failure(
                message_id,
                parts,
                "BULKSMSBD_INVALID_RESPONSE",
                "SMS provider response was invalid.",
            )

        code = str(body.get("response_code", "")).strip()
        provider_message_id = body.get("message_id")
        resolved_message_id = str(provider_message_id or message_id)

        if code == _SUCCESS_CODE:
            return SMSDeliveryResult(
                success=True,
                message_id=resolved_message_id,
                status="QUEUED",
                provider=self.provider_name,
                raw_response={"response_code": code, "message_id": provider_message_id},
                parts_count=parts,
            )

        status, safe_message = _ERROR_MESSAGES.get(
            code, ("FAILED", "SMS provider rejected the message.")
        )
        return SMSDeliveryResult(
            success=False,
            message_id=resolved_message_id,
            status=status,
            provider=self.provider_name,
            raw_response={"response_code": code, "message_id": provider_message_id},
            error_code=f"BULKSMSBD_{code}" if code else "BULKSMSBD_REJECTED",
            error_message=safe_message,
            parts_count=parts,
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

    def _failure(self, message_id: str, parts: int, code: str, message: str) -> SMSDeliveryResult:
        return SMSDeliveryResult(
            success=False,
            message_id=message_id,
            status="FAILED",
            provider=self.provider_name,
            error_code=code,
            error_message=message,
            parts_count=parts,
        )
