"""Celery tasks for outbox message execution and periodic sweeping."""

import logging
from datetime import timedelta

from celery import shared_task
from django.db import transaction
from django.utils import timezone

from apps.institutions.context import tenant_context

from .dispatcher import get_outbox_handler
from .models import OutboxMessage, OutboxStatus

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=5, default_retry_delay=10)
def dispatch_outbox_message(self, message_id: str):
    """Execute a single outbox message using its registered domain handler."""
    with transaction.atomic():
        try:
            message = OutboxMessage.objects.select_for_update().get(id=message_id)
        except OutboxMessage.DoesNotExist:
            logger.error("OutboxMessage %s does not exist.", message_id)
            return

        if message.status == OutboxStatus.DELIVERED:
            logger.info("OutboxMessage %s is already delivered. Skipping.", message_id)
            return

        handler = get_outbox_handler(message.event_type)
        if not handler:
            err = f"No registered handler for event_type '{message.event_type}'"
            logger.error(err)
            message.status = OutboxStatus.FAILED
            message.error_message = err
            message.save(update_fields=["status", "error_message"])
            return

        message.status = OutboxStatus.PROCESSING
        message.save(update_fields=["status"])

    # Execute outside the lock transaction to avoid holding table locks during network calls
    try:
        with tenant_context(message.institution_id):
            handler(message)
        with transaction.atomic():
            message.status = OutboxStatus.DELIVERED
            message.processed_at = timezone.now()
            message.error_message = None
            message.save(update_fields=["status", "processed_at", "error_message"])
        logger.info("OutboxMessage %s (%s) delivered successfully.", message_id, message.event_type)
    except Exception as exc:
        logger.exception("Failed to dispatch OutboxMessage %s: %s", message_id, exc)
        with transaction.atomic():
            message.retry_count += 1
            message.error_message = str(exc)
            if message.retry_count >= message.max_retries:
                message.status = OutboxStatus.FAILED
            else:
                message.status = OutboxStatus.PENDING
            message.save(update_fields=["status", "retry_count", "error_message"])

        if message.status != OutboxStatus.FAILED:
            # Exponential backoff retry: 10s, 20s, 40s...
            countdown = 10 * (2 ** (message.retry_count - 1))
            raise self.retry(exc=exc, countdown=countdown) from exc


@shared_task
def sweep_pending_outbox_messages(grace_seconds: int = 60, batch_size: int = 100):
    """Periodic task discovering un-dispatched pending messages and enqueuing them."""
    cutoff = timezone.now() - timedelta(seconds=grace_seconds)
    pending_ids = list(
        OutboxMessage.objects.filter(
            status=OutboxStatus.PENDING,
            scheduled_at__lte=cutoff,
        )
        .order_by("scheduled_at")
        .values_list("id", flat=True)[:batch_size]
    )

    dispatched_count = 0
    for message_id in pending_ids:
        try:
            dispatch_outbox_message.delay(str(message_id))
            dispatched_count += 1
        except Exception as exc:
            logger.error("Sweeper failed to enqueue OutboxMessage %s: %s", message_id, exc)

    if dispatched_count > 0:
        logger.info("Outbox sweeper dispatched %d pending messages.", dispatched_count)
    return dispatched_count
