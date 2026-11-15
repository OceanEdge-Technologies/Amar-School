"""Audit logging service functions for event persistence and querying (M3.7, OCE-69).

Derived from D06 (Section 13.3) and D08 (Section 9).
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from django.db.models import QuerySet
from django.utils import timezone

from apps.api.logging import get_current_request_id
from apps.institutions.context import get_current_tenant_id
from apps.institutions.models import Institution

from .models import AuditEvent, AuditSource

logger = logging.getLogger("apps.common.audit")

# Case-insensitive substrings indicating sensitive credentials or authentication secrets
# Derived from D08 Section 9 and AUTH-004
SENSITIVE_KEY_SUBSTRINGS = {
    "password",
    "pin",
    "otp",
    "secret",
    "token",
    "authorization",
    "cookie",
    "sessionid",
    "csrf",
    "access_key",
    "private_key",
    "credit_card",
    "cvv",
}


def sanitize_audit_payload(value: Any) -> Any:
    """Recursively scrub sensitive keys and credential data from audit payloads.

    Ensures passwords, PINs, OTPs, auth tokens, session cookies, and secrets are
    redacted to '[REDACTED]' before persistence (D08 Section 9, AUTH-004).
    """
    if isinstance(value, dict):
        sanitized = {}
        for k, v in value.items():
            k_lower = str(k).lower()
            if any(sub in k_lower for sub in SENSITIVE_KEY_SUBSTRINGS):
                sanitized[k] = "[REDACTED]"
            else:
                sanitized[k] = sanitize_audit_payload(v)
        return sanitized
    elif isinstance(value, list | tuple):
        return [sanitize_audit_payload(item) for item in value]
    elif isinstance(value, set):
        return [sanitize_audit_payload(item) for item in sorted(value, key=str)]
    return value


def record_audit_event(
    *,
    action_code: str,
    entity_type: str,
    entity_id: Any | None = None,
    institution: Institution | None = None,
    institution_id: int | str | None = None,
    actor_user: Any | None = None,
    actor_membership: Any | None = None,
    actor_label: str = "",
    source: str = AuditSource.API,
    ip_address: str | None = None,
    user_agent: str = "",
    request_id: str | None = None,
    before_data: dict[str, Any] | None = None,
    after_data: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
    occurred_at: datetime | None = None,
) -> AuditEvent:
    """Persist an append-only, sanitized audit record for tenant or platform operations.

    Args:
        action_code: Dot-notated action name (e.g. 'auth.login.success', 'leave.student.override').
        entity_type: Target domain entity (e.g. 'user', 'guardian', 'leave_request').
        entity_id: Identifier of the target entity.
        institution: Optional target Institution instance.
        institution_id: Optional target Institution ID (inferred from tenant context if absent).
        actor_user: Optional User instance acting on the entity.
        actor_membership: Optional InstitutionMembership instance of the actor.
        actor_label: Descriptive label for the actor when User is absent/anonymous.
        source: Origin of the event (API, JOB, SYSTEM).
        ip_address: Client IP address.
        user_agent: Client User-Agent string.
        request_id: Correlation ID (inferred from current request context if absent).
        before_data: Entity state before mutation (sanitized recursively).
        after_data: Entity state after mutation (sanitized recursively).
        metadata: Additional contextual attributes (sanitized recursively).
        occurred_at: Explicit timestamp (defaults to timezone.now()).

    Returns:
        The newly created immutable AuditEvent instance.
    """
    # 1. Resolve institution context
    target_inst_id = institution_id
    if target_inst_id is None and institution is not None:
        target_inst_id = getattr(institution, "id", None)
    if target_inst_id is None:
        target_inst_id = get_current_tenant_id()

    # 2. Resolve request / correlation ID
    resolved_request_id = request_id or get_current_request_id() or ""

    # 3. Resolve actor user & actor label
    user_instance = None
    if actor_user is not None and hasattr(actor_user, "id") and hasattr(actor_user, "phone_number"):
        user_instance = actor_user

    membership_instance = None
    if (
        actor_membership is not None
        and hasattr(actor_membership, "id")
        and hasattr(actor_membership, "role")
    ):
        membership_instance = actor_membership

    resolved_label = actor_label
    if not resolved_label:
        if user_instance is not None:
            resolved_label = str(
                getattr(user_instance, "name", "") or getattr(user_instance, "phone_number", "")
            )
        elif actor_user is not None:
            resolved_label = str(getattr(actor_user, "id", actor_user))
        else:
            resolved_label = "system"

    # 4. Recursively sanitize payloads
    clean_before = sanitize_audit_payload(before_data or {})
    clean_after = sanitize_audit_payload(after_data or {})
    clean_metadata = sanitize_audit_payload(metadata or {})

    # 5. Persist via all_objects to bypass tenant deny-by-default for platform events
    event = AuditEvent.all_objects.create(
        institution_id=target_inst_id,
        actor_user=user_instance,
        actor_membership=membership_instance,
        actor_label=resolved_label[:255],
        action_code=action_code,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        occurred_at=occurred_at or timezone.now(),
        request_id=resolved_request_id[:100] if resolved_request_id else None,
        source=source if source in AuditSource.values else AuditSource.API,
        ip_address=ip_address,
        user_agent=user_agent[:512] if user_agent else "",
        before_data=clean_before,
        after_data=clean_after,
        metadata=clean_metadata,
    )

    # 6. Structured JSON operational log
    logger.info(
        "AuditEvent [%s]: action=%s entity=%s:%s actor=%s inst=%s req=%s",
        event.source,
        event.action_code,
        event.entity_type,
        event.entity_id,
        event.actor_label,
        target_inst_id,
        resolved_request_id,
        extra={
            "audit_event_id": str(event.id),
            "action_code": event.action_code,
            "entity_type": event.entity_type,
            "entity_id": event.entity_id,
            "institution_id": target_inst_id,
            "actor_user_id": user_instance.id if user_instance else None,
            "source": event.source,
            "request_id": resolved_request_id,
        },
    )

    return event


def get_audit_trail(
    institution_id: int | str,
    *,
    action_code: str | None = None,
    entity_type: str | None = None,
    entity_id: str | None = None,
    actor_user_id: int | str | None = None,
    source: str | None = None,
    start_date: datetime | str | None = None,
    end_date: datetime | str | None = None,
    request_id: str | None = None,
) -> QuerySet[AuditEvent]:
    """Retrieve audit events strictly scoped to an institution with optional filtering.

    Enforces tenant boundary: Events from other institutions and platform-level events
    are strictly excluded (PRD TEN-005, TEN-006, AUTHZ-002).
    """
    qs = AuditEvent.all_objects.filter(institution_id=institution_id)

    if action_code:
        qs = qs.filter(action_code=action_code)

    if entity_type:
        qs = qs.filter(entity_type=entity_type)

    if entity_id:
        qs = qs.filter(entity_id=str(entity_id))

    if actor_user_id:
        qs = qs.filter(actor_user_id=actor_user_id)

    if source:
        qs = qs.filter(source=source)

    if request_id:
        qs = qs.filter(request_id=request_id)

    if start_date:
        qs = qs.filter(occurred_at__gte=start_date)

    if end_date:
        qs = qs.filter(occurred_at__lte=end_date)

    return qs.order_by("-occurred_at")
