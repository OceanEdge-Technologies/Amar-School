"""Operational metrics collector for shared background jobs, outbox, messages, and files (OCE-77)."""

from __future__ import annotations

import logging
from typing import Any

from django.conf import settings

from apps.common.notifications.models import NotificationDelivery, SMSMessage
from apps.common.outbox.models import OutboxMessage, OutboxStatus
from apps.common.storage.models import StoredFile
from apps.common.tasks.models import DeadLetterStatus, DeadLetterTask

logger = logging.getLogger("apps.common.observability.collector")


def collect_operational_metrics() -> dict[str, Any]:
    """Collect real-time operational indicators across shared services without blocking."""
    metrics: dict[str, Any] = {
        "queues": _collect_queue_depths(),
        "outbox": _collect_outbox_metrics(),
        "dead_letters": _collect_dead_letter_metrics(),
        "sms": _collect_sms_metrics(),
        "notifications": _collect_notification_metrics(),
        "storage": _collect_storage_metrics(),
    }
    return metrics


def _collect_queue_depths() -> dict[str, int]:
    """Inspect queue depths across dedicated priority queues."""
    queues = {
        "high_priority": 0,
        "default": 0,
        "bulk": 0,
        "batch": 0,
    }

    # If in test/eager mode, queues are processed synchronously in-memory
    if getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False):
        return queues

    try:
        from config.celery import app as celery_app

        with celery_app.connection_for_read() as conn:
            channel = conn.default_channel
            for queue_name in queues:
                try:
                    # In Redis broker, queue length is retrieved via client.llen
                    client = getattr(channel, "client", None)
                    if client and hasattr(client, "llen"):
                        depth = client.llen(queue_name)
                        queues[queue_name] = max(0, int(depth))
                except Exception as q_exc:
                    logger.debug("Could not inspect queue '%s': %s", queue_name, q_exc)
    except Exception as exc:
        logger.warning("Queue depth inspection failed: %s", exc)

    return queues


def _collect_outbox_metrics() -> dict[str, int]:
    """Collect transactional outbox counts."""
    try:
        return {
            "pending": OutboxMessage.objects.filter(status=OutboxStatus.PENDING).count(),
            "processing": OutboxMessage.objects.filter(status=OutboxStatus.PROCESSING).count(),
            "failed": OutboxMessage.objects.filter(status=OutboxStatus.FAILED).count(),
            "delivered_total": OutboxMessage.objects.filter(status=OutboxStatus.DELIVERED).count(),
        }
    except Exception as exc:
        logger.warning("Outbox metrics collection failed: %s", exc)
        return {"pending": 0, "processing": 0, "failed": 0, "delivered_total": 0}


def _collect_dead_letter_metrics() -> dict[str, int]:
    """Collect dead-letter task statistics."""
    try:
        return {
            "unresolved": DeadLetterTask.all_objects.filter(status=DeadLetterStatus.FAILED).count(),
            "retrying": DeadLetterTask.all_objects.filter(status=DeadLetterStatus.RETRYING).count(),
            "resolved": DeadLetterTask.all_objects.filter(status=DeadLetterStatus.RESOLVED).count(),
            "total": DeadLetterTask.all_objects.count(),
        }
    except Exception as exc:
        logger.warning("Dead letter metrics collection failed: %s", exc)
        return {"unresolved": 0, "retrying": 0, "resolved": 0, "total": 0}


def _collect_sms_metrics() -> dict[str, int]:
    """Collect SMS dispatch counts."""
    try:
        return {
            "total_dispatched": SMSMessage.all_objects.count(),
            "failed": SMSMessage.all_objects.filter(status="FAILED").count(),
        }
    except Exception as exc:
        logger.warning("SMS metrics collection failed: %s", exc)
        return {"total_dispatched": 0, "failed": 0}


def _collect_notification_metrics() -> dict[str, int]:
    """Collect multi-channel notification delivery counts."""
    try:
        return {
            "total_deliveries": NotificationDelivery.all_objects.count(),
            "failed": NotificationDelivery.all_objects.filter(status="FAILED").count(),
            "skipped": NotificationDelivery.all_objects.filter(status="SKIPPED").count(),
        }
    except Exception as exc:
        logger.warning("Notification metrics collection failed: %s", exc)
        return {"total_deliveries": 0, "failed": 0, "skipped": 0}


def _collect_storage_metrics() -> dict[str, int]:
    """Collect stored file count."""
    try:
        return {
            "total_files": StoredFile.all_objects.count(),
            "active_files": StoredFile.all_objects.filter(is_deleted=False).count(),
        }
    except Exception as exc:
        logger.warning("Storage metrics collection failed: %s", exc)
        return {"total_files": 0, "active_files": 0}
