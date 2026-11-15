"""Models for dead-letter task failure capture and inspection (M4.1, OCE-71)."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantManager


class DeadLetterStatus(models.TextChoices):
    FAILED = "FAILED", _("Failed")
    RETRYING = "RETRYING", _("Retrying")
    RESOLVED = "RESOLVED", _("Resolved")
    IGNORED = "IGNORED", _("Ignored")


class DeadLetterTask(models.Model):
    """Stores dead-lettered background tasks that exhausted retries or failed fatally (M4.1, OCE-71).

    Ensures zero silent task failures and provides full administrative traceability
    and safe manual retry capability.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    task_id = models.CharField(max_length=255, db_index=True)
    task_name = models.CharField(max_length=255, db_index=True)
    queue = models.CharField(max_length=64, default="default")
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="dead_letter_tasks",
    )
    correlation_id = models.CharField(max_length=64, blank=True, default="")
    args = models.JSONField(default=list, blank=True)
    kwargs = models.JSONField(default=dict, blank=True)
    exception_class = models.CharField(max_length=255)
    error_message = models.TextField()
    traceback = models.TextField(blank=True, default="")
    retry_count = models.PositiveIntegerField(default=0)
    status = models.CharField(
        max_length=32,
        choices=DeadLetterStatus.choices,
        default=DeadLetterStatus.FAILED,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_dead_letters",
    )

    all_objects = models.Manager()
    objects = TenantManager()

    class Meta:
        db_table = "dead_letter_tasks"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["institution", "status", "-created_at"]),
            models.Index(fields=["task_name", "status"]),
        ]

    def __str__(self) -> str:
        return f"DeadLetterTask {self.task_name} [{self.task_id}] ({self.status})"
