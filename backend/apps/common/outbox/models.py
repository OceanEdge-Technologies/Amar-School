"""Transactional outbox model."""

import uuid

from django.db import models
from django.utils import timezone


class OutboxStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    PROCESSING = "PROCESSING", "Processing"
    DELIVERED = "DELIVERED", "Delivered"
    FAILED = "FAILED", "Failed"


class OutboxMessage(models.Model):
    """Stores outgoing events and background tasks transactionally with business records."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # Multi-tenancy: Strictly scoped by institution (TEN-004)
    institution_id = models.BigIntegerField(db_index=True)

    # Domain event name (e.g., 'sms.guardian.attendance', 'notifications.result.published')
    event_type = models.CharField(max_length=128, db_index=True)

    # Serialized parameters and metadata for the asynchronous worker
    payload = models.JSONField(default=dict)

    # Lifecycle status
    status = models.CharField(
        max_length=20,
        choices=OutboxStatus.choices,
        default=OutboxStatus.PENDING,
        db_index=True,
    )

    # Unique identifier to prevent duplicate processing on retries
    idempotency_key = models.CharField(max_length=128, unique=True)

    retry_count = models.PositiveSmallIntegerField(default=0)
    max_retries = models.PositiveSmallIntegerField(default=5)

    # Scheduling support (e.g., delayed sends or rate-limited broadcast batches)
    scheduled_at = models.DateTimeField(default=timezone.now, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(blank=True, null=True)

    class Meta:
        db_table = "common_outbox_messages"
        ordering = ["scheduled_at", "created_at"]
        indexes = [
            # Composite index starting with institution_id (TEN-007)
            models.Index(
                fields=["institution_id", "status", "scheduled_at"],
                name="idx_outbox_inst_status_sched",
            ),
            models.Index(
                fields=["status", "scheduled_at"],
                name="idx_outbox_status_sched",
            ),
        ]

    def __str__(self):
        return f"OutboxMessage({self.id}, {self.event_type}, inst={self.institution_id}, status={self.status})"
