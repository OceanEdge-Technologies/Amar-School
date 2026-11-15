"""Asynchronous background tasks for SMS, Push, and Email notification dispatch and retries (M4.3, M4.4)."""

from __future__ import annotations

import logging
from typing import Any

from celery.exceptions import MaxRetriesExceededError
from django.utils import timezone

from apps.common.audit.models import AuditSource
from apps.common.audit.services import record_audit_event
from apps.common.notifications.models import (
    DeliveryStatus,
    NotificationDelivery,
    SMSDeliveryStatus,
    SMSMessage,
)
from apps.common.tasks.decorators import shared_tenant_task

from .factory import get_email_provider, get_push_provider, get_sms_provider
from .interface import EmailDeliveryResult, PushDeliveryResult, SMSDeliveryResult

logger = logging.getLogger("apps.common.notifications.tasks")


# ==============================================================================
# SMS Background Tasks (M4.3)
# ==============================================================================


@shared_tenant_task(
    name="apps.common.notifications.tasks.dispatch_sms_task",
    queue="notifications",
    tenant_required=False,
    max_retries=3,
    bind=True,
)
def dispatch_sms_task(
    self,
    sms_id: str,
    raw_text: str,
    institution_id: int | None = None,
) -> dict[str, Any]:
    """Execute asynchronous gateway delivery for a single SMSMessage with backoff retries.

    Args:
        sms_id: UUID string of the SMSMessage record.
        raw_text: Unmasked message text to send to telco gateway.
        institution_id: Owning institution tenant ID.

    Returns:
        Summary dict of dispatch outcome.
    """
    sms_record = SMSMessage.all_objects.filter(id=sms_id).first()
    if not sms_record:
        logger.error("dispatch_sms_task: SMSMessage %s not found", sms_id)
        return {"status": "NOT_FOUND", "sms_id": sms_id}

    if sms_record.status == SMSDeliveryStatus.DELIVERED:
        return {"status": "ALREADY_DELIVERED", "sms_id": sms_id}

    from .services import SMSService

    try:
        updated_record = SMSService._execute_provider_dispatch(
            sms_record=sms_record,
            raw_message_text=raw_text,
        )

        # If gateway returned a transient failure and we have retries remaining, retry
        if (
            updated_record.status == SMSDeliveryStatus.FAILED
            and self.request.retries < self.max_retries
        ):
            countdown = (2**self.request.retries) * 5  # 5s, 10s, 20s
            sms_record.retry_count = self.request.retries + 1
            sms_record.save(update_fields=["retry_count", "updated_at"])
            logger.warning(
                "Transient SMS delivery failure for %s, retrying in %ds (attempt %d/%d)",
                sms_id,
                countdown,
                self.request.retries + 1,
                self.max_retries,
            )
            raise self.retry(countdown=countdown)

        return {
            "sms_id": str(updated_record.id),
            "status": updated_record.status,
            "provider_message_id": updated_record.provider_message_id,
        }

    except MaxRetriesExceededError:
        logger.critical("SMS %s exhausted all %d retry attempts", sms_id, self.max_retries)
        sms_record.status = SMSDeliveryStatus.FAILED
        sms_record.error_code = "MAX_RETRIES_EXCEEDED"
        sms_record.save(update_fields=["status", "error_code", "updated_at"])
        return {"sms_id": str(sms_record.id), "status": "FAILED_RETRIES_EXHAUSTED"}
    except Exception as exc:
        if self.request.retries < self.max_retries:
            countdown = (2**self.request.retries) * 5
            sms_record.retry_count = self.request.retries + 1
            sms_record.save(update_fields=["retry_count", "updated_at"])
            raise self.retry(exc=exc, countdown=countdown) from exc
        raise


@shared_tenant_task(
    name="apps.common.notifications.tasks.dispatch_bulk_sms_task",
    queue="notifications",
    tenant_required=False,
    bind=True,
)
def dispatch_bulk_sms_task(
    self,
    sms_ids: list[str],
    raw_text: str,
    institution_id: int | None = None,
) -> dict[str, int]:
    """Execute bulk gateway delivery for a batch of pre-created SMSMessage records."""
    records = list(SMSMessage.all_objects.filter(id__in=sms_ids, status=SMSDeliveryStatus.PENDING))
    if not records:
        return {"total": 0, "delivered": 0, "failed": 0}

    provider = get_sms_provider()
    delivered_count = 0
    failed_count = 0

    recipients = [r.recipient_phone for r in records]
    sender_id = records[0].sender_id if records else "AMAR_SCHOOL"

    try:
        results: list[SMSDeliveryResult] = provider.send_bulk_sms(
            recipients=recipients,
            message_text=raw_text,
            institution_id=institution_id,
            sender_id=sender_id,
        )
    except Exception as exc:
        logger.error("Bulk SMS provider call failed: %s", exc, exc_info=True)
        results = [
            SMSDeliveryResult(
                success=False,
                message_id="",
                status=SMSDeliveryStatus.FAILED,
                provider=provider.__class__.__name__,
                error_message=str(exc),
            )
            for _ in records
        ]

    for record, res in zip(records, results, strict=False):
        record.provider_message_id = res.message_id or ""
        record.provider = res.provider or record.provider
        if res.success:
            record.status = (
                SMSDeliveryStatus.DELIVERED
                if res.status == "DELIVERED"
                else SMSDeliveryStatus.QUEUED
            )
            delivered_count += 1
        else:
            record.status = (
                SMSDeliveryStatus.REJECTED if res.status == "REJECTED" else SMSDeliveryStatus.FAILED
            )
            record.error_code = res.error_code or "BULK_SEND_ERROR"
            record.error_message = res.error_message or "Bulk send failed"
            failed_count += 1
        record.save(
            update_fields=[
                "status",
                "provider",
                "provider_message_id",
                "error_code",
                "error_message",
                "updated_at",
            ]
        )

    if records:
        first_rec = records[0]
        record_audit_event(
            action_code="sms.bulk_dispatched",
            entity_type="sms_batch",
            entity_id=str(first_rec.id),
            institution=first_rec.institution,
            source=AuditSource.JOB,
            metadata={
                "total": len(records),
                "delivered": delivered_count,
                "failed": failed_count,
                "purpose": first_rec.purpose,
            },
        )

    logger.info(
        "Bulk SMS dispatch completed: total=%d, delivered=%d, failed=%d",
        len(records),
        delivered_count,
        failed_count,
    )
    return {"total": len(records), "delivered": delivered_count, "failed": failed_count}


# ==============================================================================
# Push & Email Background Tasks (M4.4)
# ==============================================================================


@shared_tenant_task(
    name="apps.common.notifications.tasks.dispatch_email_task",
    queue="notifications",
    tenant_required=False,
    max_retries=3,
    bind=True,
)
def dispatch_email_task(
    self,
    delivery_id: str,
    institution_id: int | None = None,
) -> dict[str, Any]:
    """Execute asynchronous email delivery with bounded backoff retries."""
    delivery = NotificationDelivery.all_objects.filter(id=delivery_id).first()
    if not delivery:
        logger.error("dispatch_email_task: NotificationDelivery %s not found", delivery_id)
        return {"status": "NOT_FOUND", "delivery_id": delivery_id}

    if delivery.status in [DeliveryStatus.DELIVERED, DeliveryStatus.SKIPPED]:
        return {"status": delivery.status, "delivery_id": delivery_id}

    provider = get_email_provider()
    try:
        html_body = delivery.metadata.get("html_body")
        result: EmailDeliveryResult = provider.send_email(
            to_email=delivery.recipient_target,
            subject=delivery.title,
            body=delivery.body,
            html_body=html_body,
            institution_id=institution_id,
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
            return {"status": "DELIVERED", "delivery_id": delivery_id}

        # Failed delivery - check retry
        delivery.status = DeliveryStatus.FAILED
        delivery.error_code = result.error_code or "EMAIL_DELIVERY_FAILED"
        delivery.error_message = result.error_message or "Email provider rejected delivery"

        if self.request.retries < self.max_retries:
            countdown = (2**self.request.retries) * 5
            delivery.retry_count = self.request.retries + 1
            delivery.save(
                update_fields=[
                    "status",
                    "provider",
                    "provider_message_id",
                    "error_code",
                    "error_message",
                    "retry_count",
                    "updated_at",
                ]
            )
            logger.warning(
                "Transient email delivery failure for %s, retrying in %ds (attempt %d/%d)",
                delivery_id,
                countdown,
                self.request.retries + 1,
                self.max_retries,
            )
            raise self.retry(countdown=countdown)

        delivery.save(
            update_fields=[
                "status",
                "provider",
                "provider_message_id",
                "error_code",
                "error_message",
                "updated_at",
            ]
        )
        return {"status": "FAILED", "delivery_id": delivery_id}

    except MaxRetriesExceededError:
        logger.critical("Email %s exhausted all %d retry attempts", delivery_id, self.max_retries)
        delivery.status = DeliveryStatus.FAILED
        delivery.error_code = "MAX_RETRIES_EXCEEDED"
        delivery.save(update_fields=["status", "error_code", "updated_at"])
        return {"delivery_id": delivery_id, "status": "FAILED_RETRIES_EXHAUSTED"}
    except Exception as exc:
        if self.request.retries < self.max_retries:
            countdown = (2**self.request.retries) * 5
            delivery.retry_count = self.request.retries + 1
            delivery.save(update_fields=["retry_count", "updated_at"])
            raise self.retry(exc=exc, countdown=countdown) from exc
        raise


@shared_tenant_task(
    name="apps.common.notifications.tasks.dispatch_push_task",
    queue="notifications",
    tenant_required=False,
    max_retries=3,
    bind=True,
)
def dispatch_push_task(
    self,
    delivery_id: str,
    institution_id: int | None = None,
) -> dict[str, Any]:
    """Execute asynchronous push notification delivery with bounded backoff retries."""
    delivery = NotificationDelivery.all_objects.filter(id=delivery_id).first()
    if not delivery:
        logger.error("dispatch_push_task: NotificationDelivery %s not found", delivery_id)
        return {"status": "NOT_FOUND", "delivery_id": delivery_id}

    if delivery.status in [DeliveryStatus.DELIVERED, DeliveryStatus.SKIPPED]:
        return {"status": delivery.status, "delivery_id": delivery_id}

    provider = get_push_provider()
    try:
        data_payload = delivery.metadata.get("data", {})
        result: PushDeliveryResult = provider.send_push(
            device_tokens=[delivery.recipient_target],
            title=delivery.title,
            body=delivery.body,
            data=data_payload,
            institution_id=institution_id,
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
            return {"status": "DELIVERED", "delivery_id": delivery_id}

        delivery.status = DeliveryStatus.FAILED
        delivery.error_code = result.error_code or "PUSH_DELIVERY_FAILED"
        delivery.error_message = result.error_message or "Push provider rejected token"

        if self.request.retries < self.max_retries:
            countdown = (2**self.request.retries) * 5
            delivery.retry_count = self.request.retries + 1
            delivery.save(
                update_fields=[
                    "status",
                    "provider",
                    "provider_message_id",
                    "error_code",
                    "error_message",
                    "retry_count",
                    "updated_at",
                ]
            )
            logger.warning(
                "Transient push delivery failure for %s, retrying in %ds (attempt %d/%d)",
                delivery_id,
                countdown,
                self.request.retries + 1,
                self.max_retries,
            )
            raise self.retry(countdown=countdown)

        delivery.save(
            update_fields=[
                "status",
                "provider",
                "provider_message_id",
                "error_code",
                "error_message",
                "updated_at",
            ]
        )
        return {"status": "FAILED", "delivery_id": delivery_id}

    except MaxRetriesExceededError:
        logger.critical("Push %s exhausted all %d retry attempts", delivery_id, self.max_retries)
        delivery.status = DeliveryStatus.FAILED
        delivery.error_code = "MAX_RETRIES_EXCEEDED"
        delivery.save(update_fields=["status", "error_code", "updated_at"])
        return {"delivery_id": delivery_id, "status": "FAILED_RETRIES_EXHAUSTED"}
    except Exception as exc:
        if self.request.retries < self.max_retries:
            countdown = (2**self.request.retries) * 5
            delivery.retry_count = self.request.retries + 1
            delivery.save(update_fields=["retry_count", "updated_at"])
            raise self.retry(exc=exc, countdown=countdown) from exc
        raise
