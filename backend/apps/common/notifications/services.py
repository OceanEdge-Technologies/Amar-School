"""Service layer for SMS dispatch, delivery orchestration, and reliability (M4.3, OCE-73).

Enforces:
- E.164 phone normalization (+8801XXXXXXXXX).
- Sensitive OTP code masking before database persistence (AUTH-004, D08 Section 9).
- Idempotency deduplication via idempotency keys to prevent duplicate telco charges.
- Rate limiting / abuse defense per recipient and tenant.
- Audit event emission for dispatched and failed SMS messages.
- Celery asynchronous dispatch with exponential backoff retries.
"""

from __future__ import annotations

import logging
import re
from typing import Any

from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.common.audit.models import AuditSource
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.models import User
from apps.users.validators import normalize_phone_number

from .encoding import calculate_sms_parts
from .factory import get_sms_provider
from .interface import SMSDeliveryResult
from .models import SMSDeliveryStatus, SMSMessage, SMSPurpose

logger = logging.getLogger("apps.common.notifications.sms")

# Rate limit thresholds
MAX_SMS_PER_RECIPIENT_HOURLY = 20
RECIPIENT_RATE_LIMIT_TTL = 3600  # 1 hour in seconds


class SMSServiceError(Exception):
    """Base exception for SMS dispatch operations."""


class SMSRateLimitExceededError(SMSServiceError):
    """Raised when recipient or tenant SMS dispatch rate limit is exceeded."""


class SMSDeliveryError(SMSServiceError):
    """Raised when gateway fails to accept or deliver the SMS."""


def mask_sensitive_sms_content(message_text: str, purpose: str) -> str:
    """Mask sensitive OTP codes and authentication tokens before persistence.

    Ensures compliance with D08 Section 9 and AUTH-004:
    Raw verification codes are never stored in plaintext in the database or audit logs.
    """
    if purpose == SMSPurpose.OTP or "code" in message_text.lower():
        # Mask 4 to 6 digit standalone numbers or codes following 'code:' or 'code is'
        masked = re.sub(r"(code[:\s]+)(\d{4,6})", r"\1******", message_text, flags=re.IGNORECASE)
        masked = re.sub(r"\b(\d{4,6})\b", "******", masked)
        return masked
    return message_text


def check_recipient_rate_limit(recipient_phone: str) -> None:
    """Enforce abuse protection rate limiting per recipient phone number."""
    cache_key = f"as:ratelimit:sms:recipient:{recipient_phone}"
    try:
        current_count = cache.get(cache_key, 0)
        if current_count >= MAX_SMS_PER_RECIPIENT_HOURLY:
            logger.warning("SMS rate limit exceeded for recipient: %s", recipient_phone)
            raise SMSRateLimitExceededError(
                _(
                    f"Rate limit exceeded. Maximum {MAX_SMS_PER_RECIPIENT_HOURLY} SMS per hour allowed."
                )
            )
        # Increment counter atomically
        if current_count == 0:
            cache.set(cache_key, 1, timeout=RECIPIENT_RATE_LIMIT_TTL)
        else:
            try:
                cache.incr(cache_key)
            except Exception:
                cache.set(cache_key, current_count + 1, timeout=RECIPIENT_RATE_LIMIT_TTL)
    except SMSRateLimitExceededError:
        raise
    except Exception as exc:
        # Cache failure should not block emergency SMS; log and proceed
        logger.error("Failed to check SMS rate limit cache: %s", exc)


class SMSService:
    """Central domain service orchestrating SMS dispatch, normalization, and auditing."""

    @classmethod
    def send_single_sms(
        cls,
        *,
        recipient_phone: str,
        message_text: str,
        purpose: str = SMSPurpose.GENERAL_ANNOUNCEMENT,
        institution: Institution | None = None,
        sender_id: str | None = None,
        sent_by_user: User | None = None,
        idempotency_key: str | None = None,
        is_async: bool = False,
        metadata: dict[str, Any] | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> SMSMessage:
        """Validate, record, and dispatch a single SMS message.

        Args:
            recipient_phone: Destination phone number (normalized to E.164).
            message_text: Message body (supports GSM-7 ASCII and UTF-8 Bangla).
            purpose: SMSPurpose categorization.
            institution: Tenant institution (optional for platform OTPs).
            sender_id: Alphanumeric sender ID / mask.
            sent_by_user: Optional actor user who authorized the send.
            idempotency_key: Optional deduplication key.
            is_async: If True, queues the task to Celery notifications queue.
            metadata: Context metadata.
            request_id: Tracing correlation ID.
            ip_address: Client IP address.

        Returns:
            The created or deduplicated SMSMessage instance.

        Raises:
            ValidationError: If phone or content is invalid.
            SMSRateLimitExceededError: If rate limit is exceeded.
            SMSDeliveryError: If synchronous delivery fails fatally.
        """
        # 1. Normalize and validate phone number
        normalized_phone = normalize_phone_number(recipient_phone)

        # 2. Check rate limit
        check_recipient_rate_limit(normalized_phone)

        # 3. Idempotency deduplication check
        if idempotency_key:
            existing = SMSMessage.all_objects.filter(
                institution=institution,
                idempotency_key=idempotency_key,
            ).first()
            if existing and existing.status in (
                SMSDeliveryStatus.DELIVERED,
                SMSDeliveryStatus.QUEUED,
                SMSDeliveryStatus.PENDING,
            ):
                logger.info(
                    "Idempotency hit for SMS (key=%s, msg_id=%s, status=%s)",
                    idempotency_key,
                    existing.id,
                    existing.status,
                )
                return existing

        # 4. Calculate multipart encoding
        parts, encoding, _char_count = calculate_sms_parts(message_text)

        # 5. Mask sensitive OTP codes for database persistence
        sanitized_text = mask_sensitive_sms_content(message_text, purpose)

        resolved_sender_id = sender_id or getattr(institution, "code", None) or "AMAR_SCHOOL"

        # 6. Create record in PENDING state
        with transaction.atomic():
            sms_record = SMSMessage.all_objects.create(
                institution=institution,
                recipient_phone=normalized_phone,
                message_text=sanitized_text,
                sender_id=resolved_sender_id[:50],
                purpose=purpose,
                provider=get_sms_provider().__class__.__name__.lower().replace("provider", ""),
                status=SMSDeliveryStatus.PENDING,
                parts_count=parts,
                encoding=encoding,
                idempotency_key=idempotency_key,
                sent_by_user=sent_by_user,
                metadata=metadata or {},
            )

        # 7. Dispatch
        if is_async:
            from .tasks import dispatch_sms_task

            inst_id = institution.id if institution else None
            dispatch_sms_task.apply_async(
                kwargs={
                    "sms_id": str(sms_record.id),
                    "raw_text": message_text,
                    "institution_id": inst_id,
                },
                queue="notifications",
            )
            return sms_record

        # Synchronous execution
        return cls._execute_provider_dispatch(
            sms_record=sms_record,
            raw_message_text=message_text,
            request_id=request_id,
            ip_address=ip_address,
        )

    @classmethod
    def _execute_provider_dispatch(
        cls,
        *,
        sms_record: SMSMessage,
        raw_message_text: str,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> SMSMessage:
        """Execute physical gateway dispatch and update SMSMessage record."""
        provider = get_sms_provider()
        inst_id = sms_record.institution_id if sms_record.institution else None

        try:
            delivery_result: SMSDeliveryResult = provider.send_sms(
                recipient=sms_record.recipient_phone,
                message_text=raw_message_text,
                institution_id=inst_id,
                sender_id=sms_record.sender_id,
                metadata={"sms_record_id": str(sms_record.id), "purpose": sms_record.purpose},
            )
        except Exception as exc:
            logger.error("SMS provider threw exception during send: %s", exc, exc_info=True)
            delivery_result = SMSDeliveryResult(
                success=False,
                message_id="",
                status=SMSDeliveryStatus.FAILED,
                provider=provider.__class__.__name__,
                error_code="PROVIDER_EXCEPTION",
                error_message=str(exc),
            )

        now = timezone.now()
        sms_record.sent_at = now
        sms_record.provider_message_id = delivery_result.message_id or ""
        sms_record.provider = delivery_result.provider or sms_record.provider

        if delivery_result.success:
            sms_record.status = (
                SMSDeliveryStatus.DELIVERED
                if delivery_result.status == "DELIVERED"
                else SMSDeliveryStatus.QUEUED
            )
            sms_record.delivered_at = (
                now if sms_record.status == SMSDeliveryStatus.DELIVERED else None
            )
            sms_record.error_code = ""
            sms_record.error_message = ""
            sms_record.save(
                update_fields=[
                    "status",
                    "provider",
                    "provider_message_id",
                    "sent_at",
                    "delivered_at",
                    "error_code",
                    "error_message",
                    "updated_at",
                ]
            )

            # Record audit event
            record_audit_event(
                action_code="sms.dispatched",
                entity_type="sms_message",
                entity_id=str(sms_record.id),
                institution=sms_record.institution,
                actor_user=sms_record.sent_by_user,
                source=AuditSource.API,
                ip_address=ip_address,
                request_id=request_id,
                metadata={
                    "recipient": sms_record.recipient_phone,
                    "purpose": sms_record.purpose,
                    "parts": sms_record.parts_count,
                    "encoding": sms_record.encoding,
                    "provider_msg_id": sms_record.provider_message_id,
                },
            )
        else:
            sms_record.status = (
                SMSDeliveryStatus.REJECTED
                if delivery_result.status == "REJECTED"
                else SMSDeliveryStatus.FAILED
            )
            sms_record.error_code = delivery_result.error_code or "GATEWAY_ERROR"
            sms_record.error_message = delivery_result.error_message or "Gateway delivery failed"
            sms_record.save(
                update_fields=[
                    "status",
                    "provider",
                    "provider_message_id",
                    "sent_at",
                    "error_code",
                    "error_message",
                    "updated_at",
                ]
            )

            record_audit_event(
                action_code="sms.failed",
                entity_type="sms_message",
                entity_id=str(sms_record.id),
                institution=sms_record.institution,
                actor_user=sms_record.sent_by_user,
                source=AuditSource.API,
                ip_address=ip_address,
                request_id=request_id,
                metadata={
                    "recipient": sms_record.recipient_phone,
                    "purpose": sms_record.purpose,
                    "error_code": sms_record.error_code,
                    "error_message": sms_record.error_message,
                },
            )

        return sms_record

    @classmethod
    def send_bulk_sms(
        cls,
        *,
        recipient_phones: list[str],
        message_text: str,
        purpose: str = SMSPurpose.GENERAL_ANNOUNCEMENT,
        institution: Institution,
        sender_id: str | None = None,
        sent_by_user: User | None = None,
        idempotency_key_prefix: str | None = None,
    ) -> list[SMSMessage]:
        """Bulk SMS dispatch for attendance alerts, announcements, or result publications."""
        if not recipient_phones:
            raise ValidationError(_("Recipient phones list cannot be empty."))

        # 1. Normalize and deduplicate recipient phones
        valid_recipients: list[str] = []
        for raw in recipient_phones:
            try:
                valid_recipients.append(normalize_phone_number(raw))
            except ValidationError as exc:
                logger.warning("Skipping invalid recipient phone in bulk SMS: %s (%s)", raw, exc)

        valid_recipients = list(dict.fromkeys(valid_recipients))
        if not valid_recipients:
            raise ValidationError(
                _("No valid Bangladeshi mobile numbers found in recipients list.")
            )

        parts, encoding, _char_count = calculate_sms_parts(message_text)
        sanitized_text = mask_sensitive_sms_content(message_text, purpose)
        resolved_sender = sender_id or institution.code or "AMAR_SCHOOL"

        created_records: list[SMSMessage] = []
        with transaction.atomic():
            for idx, phone in enumerate(valid_recipients):
                idemp_key = f"{idempotency_key_prefix}:{idx}" if idempotency_key_prefix else None
                rec = SMSMessage.all_objects.create(
                    institution=institution,
                    recipient_phone=phone,
                    message_text=sanitized_text,
                    sender_id=resolved_sender[:50],
                    purpose=purpose,
                    provider=get_sms_provider().__class__.__name__.lower().replace("provider", ""),
                    status=SMSDeliveryStatus.PENDING,
                    parts_count=parts,
                    encoding=encoding,
                    idempotency_key=idemp_key,
                    sent_by_user=sent_by_user,
                )
                created_records.append(rec)

        # Dispatch bulk background task
        from .tasks import dispatch_bulk_sms_task

        dispatch_bulk_sms_task.apply_async(
            kwargs={
                "sms_ids": [str(r.id) for r in created_records],
                "raw_text": message_text,
                "institution_id": institution.id,
            },
            queue="notifications",
        )

        return created_records
