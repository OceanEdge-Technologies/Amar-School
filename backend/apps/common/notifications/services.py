"""Service layer for SMS, Push, Email, and In-App notification dispatch and lifecycle (M4.3, M4.4).

Enforces:
- E.164 phone normalization (+8801XXXXXXXXX).
- Sensitive OTP code masking before database persistence (AUTH-004, D08 Section 9).
- Idempotency deduplication via idempotency keys to prevent duplicate telco charges and notifications.
- Rate limiting / abuse defense per recipient and tenant.
- Audit event emission for dispatched and failed notifications.
- Celery asynchronous dispatch with exponential backoff retries.
- Recipient fan-out across multiple channels (Email, Push, In-App).
"""

from __future__ import annotations

import logging
import re
import uuid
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
from .factory import get_email_provider, get_push_provider, get_sms_provider
from .interface import EmailDeliveryResult, PushDeliveryResult, SMSDeliveryResult
from .models import (
    DeliveryStatus,
    DevicePlatform,
    DeviceToken,
    InAppNotification,
    NotificationCategory,
    NotificationChannel,
    NotificationDelivery,
    NotificationPriority,
    SMSDeliveryStatus,
    SMSMessage,
    SMSPurpose,
)

logger = logging.getLogger("apps.common.notifications")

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
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> SMSMessage:
        """Dispatch a single SMS message."""
        # 1. Phone number normalization
        normalized_phone = normalize_phone_number(recipient_phone)

        # 2. Rate limit verification
        check_recipient_rate_limit(normalized_phone)

        # 3. Idempotency deduplication
        if idempotency_key:
            cache_key = f"as:ratelimit:sms:idemp:{idempotency_key}"
            existing_id = cache.get(cache_key)
            if existing_id:
                existing_record = SMSMessage.all_objects.filter(id=existing_id).first()
                if existing_record:
                    logger.info("Deduplicated SMS via cache key %s", idempotency_key)
                    return existing_record

            existing_record = SMSMessage.all_objects.filter(
                idempotency_key=idempotency_key,
                institution=institution,
            ).first()
            if existing_record:
                logger.info("Deduplicated SMS via DB idempotency_key %s", idempotency_key)
                return existing_record

        # 4. Content analysis & character calculations
        parts, encoding, _char_count = calculate_sms_parts(message_text)

        # 5. Mask raw OTP verification codes before persistence
        sanitized_message = mask_sensitive_sms_content(message_text, purpose)

        resolved_sender = sender_id or (institution.code if institution else "AMAR_SCHOOL")

        # 6. Create database record
        sms_record = SMSMessage.all_objects.create(
            institution=institution,
            recipient_phone=normalized_phone,
            message_text=sanitized_message,
            sender_id=resolved_sender[:50],
            purpose=purpose,
            provider=get_sms_provider().__class__.__name__.lower().replace("provider", ""),
            status=SMSDeliveryStatus.PENDING,
            parts_count=parts,
            encoding=encoding,
            idempotency_key=idempotency_key,
            sent_by_user=sent_by_user,
        )

        if idempotency_key:
            cache.set(
                f"as:ratelimit:sms:idemp:{idempotency_key}", str(sms_record.id), timeout=86400
            )

        # 7. Asynchronous or Synchronous Dispatch
        if is_async:
            from .tasks import dispatch_sms_task

            dispatch_sms_task.apply_async(
                kwargs={
                    "sms_id": str(sms_record.id),
                    "raw_text": message_text,
                    "institution_id": institution.id if institution else None,
                },
                queue="notifications",
            )
            return sms_record

        return cls._execute_provider_dispatch(
            sms_record=sms_record,
            raw_message_text=message_text,
            ip_address=ip_address,
            request_id=request_id,
        )

    @classmethod
    def _execute_provider_dispatch(
        cls,
        *,
        sms_record: SMSMessage,
        raw_message_text: str,
        ip_address: str | None = None,
        request_id: str | None = None,
    ) -> SMSMessage:
        """Internal synchronous call to the SMS provider adapter."""
        provider = get_sms_provider()
        delivery_result: SMSDeliveryResult = provider.send_sms(
            recipient=sms_record.recipient_phone,
            message_text=raw_message_text,
            institution_id=sms_record.institution_id,
            sender_id=sms_record.sender_id,
            metadata={"purpose": sms_record.purpose},
        )

        now = timezone.now()
        sms_record.sent_at = now
        sms_record.provider = delivery_result.provider
        sms_record.provider_message_id = delivery_result.message_id or ""

        if delivery_result.success:
            sms_record.status = (
                SMSDeliveryStatus.DELIVERED
                if delivery_result.status == "DELIVERED"
                else SMSDeliveryStatus.QUEUED
            )
            sms_record.delivered_at = now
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


# ==============================================================================
# Multi-Channel Notification Service (M4.4, OCE-74)
# ==============================================================================


class NotificationService:
    """Central domain service for Push, Email, and In-App alert orchestration.

    Supports:
    - User device token registration and deactivation.
    - In-app inbox alerts with read status tracking.
    - Recipient fan-out across multiple channels.
    - Asynchronous background queueing via Celery.
    - Idempotency deduplication.
    - Audit logging.
    """

    @classmethod
    def register_device_token(
        cls,
        *,
        user: User,
        token: str,
        platform: str = DevicePlatform.ANDROID,
        device_name: str = "",
    ) -> DeviceToken:
        """Register or reactivate a device push token for an authenticated user."""
        if not token or not token.strip():
            raise ValidationError(_("Device token cannot be empty."))

        cleaned_token = token.strip()
        now = timezone.now()

        device, _created = DeviceToken.objects.update_or_create(
            user=user,
            token=cleaned_token,
            defaults={
                "platform": platform,
                "device_name": device_name.strip()[:100],
                "is_active": True,
                "last_used_at": now,
            },
        )

        record_audit_event(
            action_code="notification.device_registered",
            entity_type="device_token",
            entity_id=str(device.id),
            actor_user=user,
            source=AuditSource.API,
            metadata={
                "platform": device.platform,
                "device_name": device.device_name,
            },
        )
        return device

    @classmethod
    def deactivate_device_token(cls, *, user: User, token: str) -> bool:
        """Deactivate a registered push device token (e.g. upon user logout)."""
        device = DeviceToken.objects.filter(user=user, token=token.strip()).first()
        if device:
            device.is_active = False
            device.save(update_fields=["is_active", "updated_at"])
            record_audit_event(
                action_code="notification.device_deactivated",
                entity_type="device_token",
                entity_id=str(device.id),
                actor_user=user,
                source=AuditSource.API,
                metadata={"platform": device.platform},
            )
            return True
        return False

    @classmethod
    def create_in_app_notification(
        cls,
        *,
        recipient: User,
        title: str,
        body: str,
        institution: Institution | None = None,
        category: str = NotificationCategory.ANNOUNCEMENT,
        priority: str = NotificationPriority.NORMAL,
        data: dict[str, Any] | None = None,
    ) -> InAppNotification:
        """Create a single in-app notification in the recipient's inbox."""
        return InAppNotification.objects.create(
            recipient=recipient,
            institution=institution,
            title=title,
            body=body,
            category=category,
            priority=priority,
            data=data or {},
        )

    @classmethod
    def mark_in_app_read(cls, *, user: User, notification_id: str | uuid.UUID) -> InAppNotification:
        """Mark an in-app notification as read by its recipient."""
        notif = InAppNotification.objects.filter(id=notification_id, recipient=user).first()
        if not notif:
            raise ValidationError(_("In-app notification not found or access denied."))
        notif.mark_as_read()
        return notif

    @classmethod
    def mark_all_in_app_read(cls, *, user: User, institution_id: int | None = None) -> int:
        """Mark all unread in-app notifications as read for a given user."""
        qs = InAppNotification.objects.filter(recipient=user, is_read=False)
        if institution_id is not None:
            qs = qs.filter(institution_id=institution_id)
        now = timezone.now()
        count = qs.update(is_read=True, read_at=now, updated_at=now)
        return count

    @classmethod
    def get_unread_count(cls, *, user: User, institution_id: int | None = None) -> int:
        """Return the unread notification badge count for a user."""
        qs = InAppNotification.objects.filter(recipient=user, is_read=False)
        if institution_id is not None:
            qs = qs.filter(institution_id=institution_id)
        return qs.count()

    @classmethod
    def dispatch_notification(
        cls,
        *,
        recipients: list[User | str | int],
        channels: list[str],
        title: str,
        body: str,
        institution: Institution | None = None,
        category: str = NotificationCategory.ANNOUNCEMENT,
        priority: str = NotificationPriority.NORMAL,
        data: dict[str, Any] | None = None,
        recipient_emails: dict[int | str, str] | None = None,
        idempotency_key: str | None = None,
        sent_by_user: User | None = None,
        is_async: bool = True,
    ) -> list[NotificationDelivery]:
        """Dispatch a multi-channel notification to a list of recipients with fan-out.

        Handles:
        - Fan-out to multiple users across requested channels (IN_APP, EMAIL, PUSH).
        - Idempotency deduplication per channel and recipient.
        - Background execution via Celery `notifications` queue.
        - Audit trail logging.
        """
        if not recipients:
            raise ValidationError(_("Recipients list cannot be empty."))
        if not channels:
            raise ValidationError(_("At least one notification channel must be specified."))

        # 1. Resolve recipients to User objects
        resolved_users: list[User] = []
        user_ids_to_fetch: list[int | str] = []
        for r in recipients:
            if isinstance(r, User):
                resolved_users.append(r)
            else:
                user_ids_to_fetch.append(r)

        if user_ids_to_fetch:
            fetched = list(User.objects.filter(id__in=user_ids_to_fetch))
            resolved_users.extend(fetched)

        # Deduplicate users by ID
        resolved_users = list({u.id: u for u in resolved_users}.values())
        if not resolved_users:
            raise ValidationError(_("No valid recipient users found."))

        deliveries: list[NotificationDelivery] = []
        now = timezone.now()

        # 2. Fan-out across recipients and channels
        with transaction.atomic():
            for user in resolved_users:
                for channel in channels:
                    user_idemp_key = (
                        f"{idempotency_key}:{user.id}:{channel}" if idempotency_key else None
                    )

                    # Deduplication check for single-delivery channels
                    if channel != NotificationChannel.PUSH and user_idemp_key:
                        existing = NotificationDelivery.all_objects.filter(
                            idempotency_key=user_idemp_key,
                            institution=institution,
                        ).first()
                        if existing:
                            logger.info(
                                "Deduplicated notification delivery for %s (%s)",
                                user.id,
                                channel,
                            )
                            deliveries.append(existing)
                            continue

                    if channel == NotificationChannel.IN_APP:
                        in_app = cls.create_in_app_notification(
                            recipient=user,
                            title=title,
                            body=body,
                            institution=institution,
                            category=category,
                            priority=priority,
                            data=data,
                        )
                        delivery = NotificationDelivery.all_objects.create(
                            institution=institution,
                            channel=NotificationChannel.IN_APP,
                            recipient_user=user,
                            recipient_target=str(user.id),
                            title=title,
                            body=body,
                            status=DeliveryStatus.DELIVERED,
                            provider="internal",
                            in_app_notification=in_app,
                            metadata={
                                "category": category,
                                "priority": priority,
                                "data": data or {},
                            },
                            idempotency_key=user_idemp_key,
                            sent_at=now,
                            delivered_at=now,
                        )
                        deliveries.append(delivery)

                    elif channel == NotificationChannel.EMAIL:
                        recipient_email = ""
                        if recipient_emails:
                            recipient_email = (
                                recipient_emails.get(user.id)
                                or recipient_emails.get(str(user.id))
                                or ""
                            )
                        if not recipient_email and getattr(user, "email", None):
                            recipient_email = str(getattr(user, "email", "")).strip()
                        if not recipient_email and isinstance(data, dict):
                            emails_dict = data.get("recipient_emails", {})
                            recipient_email = (
                                emails_dict.get(str(user.id)) or emails_dict.get(user.id) or ""
                            )

                        if not recipient_email:
                            delivery = NotificationDelivery.all_objects.create(
                                institution=institution,
                                channel=NotificationChannel.EMAIL,
                                recipient_user=user,
                                recipient_target="",
                                title=title,
                                body=body,
                                status=DeliveryStatus.SKIPPED,
                                error_code="NO_EMAIL_CONFIGURED",
                                error_message="User has no email address configured",
                                metadata={"data": data or {}},
                                idempotency_key=user_idemp_key,
                            )
                            deliveries.append(delivery)
                        else:
                            delivery = NotificationDelivery.all_objects.create(
                                institution=institution,
                                channel=NotificationChannel.EMAIL,
                                recipient_user=user,
                                recipient_target=recipient_email,
                                title=title,
                                body=body,
                                status=DeliveryStatus.PENDING,
                                metadata={"data": data or {}},
                                idempotency_key=user_idemp_key,
                            )
                            deliveries.append(delivery)

                            if is_async:
                                from .tasks import dispatch_email_task

                                dispatch_email_task.apply_async(
                                    kwargs={
                                        "delivery_id": str(delivery.id),
                                        "institution_id": (institution.id if institution else None),
                                    },
                                    queue="notifications",
                                )
                            else:
                                cls._execute_email_dispatch(delivery)

                    elif channel == NotificationChannel.PUSH:
                        active_tokens = list(
                            DeviceToken.objects.filter(user=user, is_active=True).values_list(
                                "token", flat=True
                            )
                        )
                        if not active_tokens:
                            if user_idemp_key:
                                existing = NotificationDelivery.all_objects.filter(
                                    idempotency_key=user_idemp_key,
                                    institution=institution,
                                ).first()
                                if existing:
                                    deliveries.append(existing)
                                    continue
                            delivery = NotificationDelivery.all_objects.create(
                                institution=institution,
                                channel=NotificationChannel.PUSH,
                                recipient_user=user,
                                recipient_target=str(user.id),
                                title=title,
                                body=body,
                                status=DeliveryStatus.SKIPPED,
                                error_code="NO_ACTIVE_DEVICE_TOKENS",
                                error_message="No active push device tokens registered for user",
                                metadata={"data": data or {}},
                                idempotency_key=user_idemp_key,
                            )
                            deliveries.append(delivery)
                        else:
                            for token in active_tokens:
                                token_idemp = (
                                    f"{user_idemp_key}:{token[:16]}" if user_idemp_key else None
                                )
                                if token_idemp:
                                    existing = NotificationDelivery.all_objects.filter(
                                        idempotency_key=token_idemp,
                                        institution=institution,
                                    ).first()
                                    if existing:
                                        deliveries.append(existing)
                                        continue
                                delivery = NotificationDelivery.all_objects.create(
                                    institution=institution,
                                    channel=NotificationChannel.PUSH,
                                    recipient_user=user,
                                    recipient_target=token,
                                    title=title,
                                    body=body,
                                    status=DeliveryStatus.PENDING,
                                    metadata={"data": data or {}, "token": token},
                                    idempotency_key=token_idemp,
                                )
                                deliveries.append(delivery)

                                if is_async:
                                    from .tasks import dispatch_push_task

                                    dispatch_push_task.apply_async(
                                        kwargs={
                                            "delivery_id": str(delivery.id),
                                            "institution_id": (
                                                institution.id if institution else None
                                            ),
                                        },
                                        queue="notifications",
                                    )
                                else:
                                    cls._execute_push_dispatch(delivery)

        # 3. Emit audit log for fan-out dispatch
        record_audit_event(
            action_code="notification.fan_out_dispatched",
            entity_type="notification_batch",
            entity_id=str(deliveries[0].id) if deliveries else "",
            institution=institution,
            actor_user=sent_by_user,
            source=AuditSource.API,
            metadata={
                "recipients_count": len(resolved_users),
                "channels": channels,
                "total_deliveries": len(deliveries),
                "category": category,
            },
        )

        return deliveries

    @classmethod
    def _execute_email_dispatch(cls, delivery: NotificationDelivery) -> NotificationDelivery:
        """Synchronously execute email provider dispatch for a delivery record."""
        provider = get_email_provider()
        html_body = delivery.metadata.get("html_body")
        result: EmailDeliveryResult = provider.send_email(
            to_email=delivery.recipient_target,
            subject=delivery.title,
            body=delivery.body,
            html_body=html_body,
            institution_id=delivery.institution_id,
            metadata=delivery.metadata,
        )

        now = timezone.now()
        delivery.sent_at = now
        delivery.provider = result.provider
        delivery.provider_message_id = result.message_id or ""

        if result.success:
            delivery.status = DeliveryStatus.DELIVERED
            delivery.delivered_at = now
            delivery.error_code = ""
            delivery.error_message = ""
        else:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_code = result.error_code or "EMAIL_DELIVERY_FAILED"
            delivery.error_message = result.error_message or "Email provider rejected delivery"

        delivery.save(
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
        return delivery

    @classmethod
    def _execute_push_dispatch(cls, delivery: NotificationDelivery) -> NotificationDelivery:
        """Synchronously execute push provider dispatch for a delivery record."""
        provider = get_push_provider()
        data_payload = delivery.metadata.get("data", {})
        result: PushDeliveryResult = provider.send_push(
            device_tokens=[delivery.recipient_target],
            title=delivery.title,
            body=delivery.body,
            data=data_payload,
            institution_id=delivery.institution_id,
            metadata=delivery.metadata,
        )

        now = timezone.now()
        delivery.sent_at = now
        delivery.provider = result.provider
        delivery.provider_message_id = result.message_id or ""

        if result.success:
            delivery.status = DeliveryStatus.DELIVERED
            delivery.delivered_at = now
            delivery.error_code = ""
            delivery.error_message = ""
        else:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_code = result.error_code or "PUSH_DELIVERY_FAILED"
            delivery.error_message = result.error_message or "Push provider rejected token"

        delivery.save(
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
        return delivery
