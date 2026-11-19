"""Data models for guardian communication workflows (OCE-55)."""

from __future__ import annotations

import uuid

from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel

from .constants import AbsenceSMSMode, CommunicationEventType, DispatchStatus


class CommunicationSetting(TenantScopedModel):
    """Institution-level communication scheduling configuration."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    absence_sms_mode = models.CharField(
        max_length=32,
        choices=AbsenceSMSMode.choices,
        default=AbsenceSMSMode.FIXED_20,
        verbose_name=_("Absence SMS schedule"),
    )

    class Meta:
        db_table = "communication_settings"
        constraints = [
            models.UniqueConstraint(
                fields=["institution"], name="unique_communication_setting_institution"
            )
        ]

    def __str__(self) -> str:
        return f"CommunicationSetting({self.institution_id}, {self.absence_sms_mode})"


class CommunicationDispatch(TenantScopedModel):
    """Idempotency ledger for one business communication batch/event."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event_type = models.CharField(max_length=32, choices=CommunicationEventType.choices)
    event_key = models.CharField(
        max_length=100,
        help_text=_("Date (YYYY-MM-DD), month (YYYY-MM), or exam UUID."),
    )
    status = models.CharField(
        max_length=20, choices=DispatchStatus.choices, default=DispatchStatus.PENDING
    )
    processed_at = models.DateTimeField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "communication_dispatches"
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "event_type", "event_key"],
                name="unique_communication_dispatch_event",
            )
        ]
        indexes = [
            models.Index(
                fields=["institution", "event_type", "status"],
                name="idx_comm_dispatch_inst_type",
            )
        ]

    def __str__(self) -> str:
        return f"{self.event_type}:{self.event_key} ({self.status})"
