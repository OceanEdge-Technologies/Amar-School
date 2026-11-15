"""Structured audit events for user lifecycle and credential modifications."""

import logging
from typing import Any

from apps.api.logging import get_current_request_id

logger = logging.getLogger("apps.users.audit")


def _build_audit_payload(
    event_type: str, actor: Any | None, data: dict[str, Any]
) -> dict[str, Any]:
    actor_id = getattr(actor, "id", str(actor) if actor else "system")
    return {
        "event_type": event_type,
        "actor": actor_id,
        "request_id": get_current_request_id() or "system",
        **data,
    }


def log_user_registered(user: Any, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="user.registered",
        actor=actor,
        data={
            "user_id": user.id,
            "phone_number": user.phone_number,
            "status": user.status,
        },
    )
    logger.info("User registered: id=%s phone=%s", user.id, user.phone_number, extra=payload)


def log_pin_changed(user: Any, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="user.pin_changed",
        actor=actor,
        data={
            "user_id": user.id,
            "phone_number": user.phone_number,
        },
    )
    # Notice: Plaintext PIN is strictly omitted from all logs (PRD AUTH-004)
    logger.info("User PIN changed: id=%s phone=%s", user.id, user.phone_number, extra=payload)


def log_pin_reset(user: Any, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="user.pin_reset",
        actor=actor,
        data={
            "user_id": user.id,
            "phone_number": user.phone_number,
        },
    )
    logger.info("User PIN reset: id=%s phone=%s", user.id, user.phone_number, extra=payload)


def log_account_status_changed(
    user: Any, old_status: str, new_status: str, actor: Any | None = None
) -> None:
    payload = _build_audit_payload(
        event_type="user.status_changed",
        actor=actor,
        data={
            "user_id": user.id,
            "phone_number": user.phone_number,
            "old_status": old_status,
            "new_status": new_status,
        },
    )
    logger.info(
        "User status changed: id=%s phone=%s from=%s to=%s",
        user.id,
        user.phone_number,
        old_status,
        new_status,
        extra=payload,
    )


def log_membership_created(membership: Any, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="membership.created",
        actor=actor,
        data={
            "membership_id": membership.id,
            "institution_id": membership.institution_id,
            "user_id": membership.user_id,
            "role": membership.role,
            "status": membership.status,
        },
    )
    logger.info(
        "Membership created: id=%s user=%s inst=%s role=%s",
        membership.id,
        membership.user_id,
        membership.institution_id,
        membership.role,
        extra=payload,
    )


def log_membership_status_changed(
    membership: Any, old_status: str, new_status: str, actor: Any | None = None
) -> None:
    payload = _build_audit_payload(
        event_type="membership.status_changed",
        actor=actor,
        data={
            "membership_id": membership.id,
            "institution_id": membership.institution_id,
            "user_id": membership.user_id,
            "old_status": old_status,
            "new_status": new_status,
        },
    )
    logger.info(
        "Membership status changed: id=%s user=%s inst=%s from=%s to=%s",
        membership.id,
        membership.user_id,
        membership.institution_id,
        old_status,
        new_status,
        extra=payload,
    )
