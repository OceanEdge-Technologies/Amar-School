"""Outbox event registration, publication, and dispatch logic."""

import logging
import uuid
from typing import Any, Callable, Dict, Optional

from django.db import transaction
from django.utils import timezone

from .models import OutboxMessage, OutboxStatus

logger = logging.getLogger(__name__)

# Registry mapping event_type string to callable handler
_EVENT_HANDLERS: Dict[str, Callable[[OutboxMessage], Any]] = {}


def register_outbox_handler(event_type: str, handler: Optional[Callable[[OutboxMessage], Any]] = None):
    """Register a handler for a given outbox event_type (can be used as decorator)."""

    def decorator(fn: Callable[[OutboxMessage], Any]):
        _EVENT_HANDLERS[event_type] = fn
        return fn

    if handler is not None:
        return decorator(handler)
    return decorator


def get_outbox_handler(event_type: str) -> Optional[Callable[[OutboxMessage], Any]]:
    """Retrieve registered handler for an event_type."""
    return _EVENT_HANDLERS.get(event_type)


def publish_outbox_event(
    institution_id: int,
    event_type: str,
    payload: Dict[str, Any],
    idempotency_key: Optional[str] = None,
    scheduled_at: Optional[timezone.datetime] = None,
) -> OutboxMessage:
    """Atomically record an outbox event in the active DB transaction and trigger Celery on commit.

    Guarantees that if the surrounding transaction rolls back, no task is sent.
    If the transaction commits, Celery is enqueued immediately.
    """
    if not idempotency_key:
        idempotency_key = f"{event_type}_{uuid.uuid4().hex}"

    if scheduled_at is None:
        scheduled_at = timezone.now()

    message = OutboxMessage.objects.create(
        institution_id=institution_id,
        event_type=event_type,
        payload=payload,
        idempotency_key=idempotency_key,
        scheduled_at=scheduled_at,
        status=OutboxStatus.PENDING,
    )

    # Delay the import to avoid circular dependencies with tasks
    def _enqueue():
        from .tasks import dispatch_outbox_message

        try:
            dispatch_outbox_message.delay(str(message.id))
        except Exception as exc:
            logger.warning(
                "Immediate Celery enqueue failed for OutboxMessage %s (%s). "
                "Periodic sweeper will dispatch this message.",
                message.id,
                exc,
            )

    transaction.on_commit(_enqueue)
    return message
