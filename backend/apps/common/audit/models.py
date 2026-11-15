"""Audit event model and immutability primitives for Amar School (M3.7, OCE-69).

Derived from D06 (Database Design Section 13.3, 15, 16) and D08 (Authentication & Security Section 9).
"""

from __future__ import annotations

import uuid

from django.core.exceptions import PermissionDenied
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.context import get_current_tenant_id


class AuditSource(models.TextChoices):
    """Origin of the audit event (D06 Section 13.3)."""

    API = "API", _("API")
    JOB = "JOB", _("Background Job")
    SYSTEM = "SYSTEM", _("System Internal")


class AuditEventQuerySet(models.QuerySet):
    """QuerySet for audit events with append-only immutability and tenant scoping."""

    def for_tenant(self, institution_id: int | str):
        """Explicitly scope this query to a specific institution."""
        return self.model.all_objects.filter(institution_id=institution_id)

    def unscoped(self):
        """Explicitly opt out of automatic tenant filtering for system/admin operations."""
        return self.model.all_objects.all()

    def platform_events(self):
        """Query platform-level events (institution is null)."""
        return self.model.all_objects.filter(institution__isnull=True)

    def update(self, **kwargs):
        """Disallow bulk updates on immutable audit events (D06 Section 13.3, D08 Section 9)."""
        raise PermissionDenied("Audit events are immutable and cannot be updated.")

    def delete(self):
        """Disallow bulk deletion on immutable audit events (D06 Section 13.3, D08 Section 9)."""
        raise PermissionDenied("Audit events are append-only and cannot be deleted.")


class AuditEventManager(models.Manager.from_queryset(AuditEventQuerySet)):
    """Default model manager for AuditEvent.

    Filters queries by `get_current_tenant_id()` automatically.
    Returns `.none()` if no tenant context is active to prevent cross-tenant leaks,
    unless `.unscoped()` or the model's `all_objects` manager is used.
    Platform-level events (`institution=None`) are not leaked into tenant queries.
    """

    def get_queryset(self):
        qs = super().get_queryset()
        tenant_id = get_current_tenant_id()
        if tenant_id is not None:
            return qs.filter(institution_id=tenant_id)
        # Deny-by-default: If no tenant context is set, return empty queryset
        return qs.none()

    def for_tenant(self, institution_id: int | str):
        """Explicitly return events for a specific institution."""
        return self.model.all_objects.filter(institution_id=institution_id)

    def unscoped(self):
        """Return an unscoped queryset across all institutions and platform events."""
        return self.model.all_objects.all()

    def platform_events(self):
        """Return platform-level events only (where institution is null)."""
        return self.model.all_objects.filter(institution__isnull=True)


class AuditEvent(models.Model):
    """Append-only audit record for Amar School platform & tenant activity.

    D06 Section 13.3 specification:
    - id: UUID PK
    - institution_id: ForeignKey to institutions.Institution, NULL only for platform-level events
    - actor_user_id: ForeignKey to users.User, NULL if system/unauthenticated/deleted
    - actor_membership_id: ForeignKey to users.InstitutionMembership, NULL if unauthenticated/platform
    - actor_label: descriptive string for the actor (e.g. phone number, service name)
    - action_code: VARCHAR(100) NOT NULL (e.g. auth.login.success, leave.student.override)
    - entity_type: VARCHAR(100) NOT NULL (e.g. user, student_document, exam)
    - entity_id: VARCHAR(255) NULL (string identifier of the target entity)
    - occurred_at: TIMESTAMPTZ NOT NULL
    - request_id: VARCHAR(100) NULL (correlation / request ID)
    - source: VARCHAR(30) (API, JOB, SYSTEM)
    - ip_address: GenericIPAddressField NULL
    - user_agent: VARCHAR(512)
    - before_data: JSONB sanitized/minimized state before mutation
    - after_data: JSONB sanitized/minimized state after mutation
    - metadata: JSONB sanitized operational context
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        db_column="institution_id",
        related_name="audit_events",
        verbose_name=_("Institution"),
    )
    actor_user = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column="actor_user_id",
        related_name="audit_events_as_actor",
        verbose_name=_("Actor User"),
    )
    actor_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column="actor_membership_id",
        related_name="audit_events_as_actor_membership",
        verbose_name=_("Actor Membership"),
    )
    actor_label = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name=_("Actor Label"),
        help_text=_("Human-readable label for the actor when user record is absent or anonymous."),
    )
    action_code = models.CharField(
        max_length=100,
        db_index=True,
        verbose_name=_("Action Code"),
        help_text=_("Standard dot-notated event type (e.g. 'auth.login.success')."),
    )
    entity_type = models.CharField(
        max_length=100,
        db_index=True,
        verbose_name=_("Entity Type"),
        help_text=_("Target domain entity type (e.g. 'user', 'guardian', 'leave_request')."),
    )
    entity_id = models.CharField(
        max_length=255,
        null=True,
        blank=True,
        db_index=True,
        verbose_name=_("Entity ID"),
        help_text=_("Target domain entity primary key / UUID."),
    )
    occurred_at = models.DateTimeField(
        default=timezone.now,
        db_index=True,
        verbose_name=_("Occurred At"),
    )
    request_id = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        db_index=True,
        verbose_name=_("Request ID"),
        help_text=_("Request correlation ID for end-to-end tracing."),
    )
    source = models.CharField(
        max_length=30,
        choices=AuditSource.choices,
        default=AuditSource.API,
        db_index=True,
        verbose_name=_("Source"),
    )
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
        verbose_name=_("IP Address"),
    )
    user_agent = models.CharField(
        max_length=512,
        blank=True,
        default="",
        verbose_name=_("User Agent"),
    )
    before_data = models.JSONField(
        default=dict,
        blank=True,
        null=True,
        verbose_name=_("Before Data"),
        help_text=_("Sanitized entity state before change. Sensitive fields redacted."),
    )
    after_data = models.JSONField(
        default=dict,
        blank=True,
        null=True,
        verbose_name=_("After Data"),
        help_text=_("Sanitized entity state after change. Sensitive fields redacted."),
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        null=True,
        verbose_name=_("Metadata"),
        help_text=_("Sanitized supplemental operational metadata."),
    )

    objects = AuditEventManager()
    all_objects = models.Manager.from_queryset(AuditEventQuerySet)()

    class Meta:
        db_table = "audit_events"
        ordering = ["-occurred_at"]
        verbose_name = _("Audit Event")
        verbose_name_plural = _("Audit Events")
        indexes = [
            models.Index(fields=["institution", "occurred_at"], name="audit_inst_occurred_idx"),
            models.Index(fields=["institution", "action_code"], name="audit_inst_action_idx"),
            models.Index(
                fields=["institution", "entity_type", "entity_id"],
                name="audit_inst_entity_idx",
            ),
            models.Index(fields=["actor_user", "occurred_at"], name="audit_actor_occurred_idx"),
            models.Index(fields=["request_id"], name="audit_request_id_idx"),
            models.Index(fields=["occurred_at"], name="audit_occurred_at_idx"),
        ]

    def __str__(self) -> str:
        inst_part = f"inst={self.institution_id}" if self.institution_id else "platform"
        return f"[{self.occurred_at.isoformat()}] {self.action_code} on {self.entity_type}:{self.entity_id} ({inst_part})"

    def save(self, *args, **kwargs):
        """Enforce append-only immutability. Existing events cannot be updated."""
        if not self._state.adding or kwargs.get("force_update", False):
            raise PermissionDenied("Audit events are immutable and cannot be updated.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        """Enforce append-only immutability. Audit events cannot be deleted."""
        raise PermissionDenied("Audit events are append-only and cannot be deleted.")
