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


def _persist_event_to_audit_store(
    *,
    event_type: str,
    actor: Any | None = None,
    entity_type: str = "system",
    entity_id: Any | None = None,
    institution_id: Any | None = None,
    source: str = "API",
    ip_address: str | None = None,
    user_agent: str = "",
    before_data: dict[str, Any] | None = None,
    after_data: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Safely persist audit record to central AuditEvent storage (M3.7, OCE-69)."""
    try:
        from apps.common.audit.models import AuditSource
        from apps.common.audit.services import record_audit_event

        actor_user = actor if (hasattr(actor, "id") and hasattr(actor, "phone_number")) else None
        actor_label = str(
            getattr(actor, "name", "")
            or getattr(actor, "phone_number", "")
            or getattr(actor, "id", actor or "system")
        )

        record_audit_event(
            action_code=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            institution_id=institution_id,
            actor_user=actor_user,
            actor_label=actor_label,
            source=getattr(AuditSource, source, AuditSource.API),
            ip_address=ip_address,
            user_agent=user_agent,
            before_data=before_data,
            after_data=after_data,
            metadata=metadata,
        )
    except Exception:
        logger.exception("Failed to persist audit event to storage for %s", event_type)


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
    _persist_event_to_audit_store(
        event_type="user.registered",
        actor=actor,
        entity_type="user",
        entity_id=user.id,
        after_data={"user_id": user.id, "phone_number": user.phone_number, "status": user.status},
    )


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
    _persist_event_to_audit_store(
        event_type="user.pin_changed",
        actor=actor,
        entity_type="user",
        entity_id=user.id,
        after_data={"user_id": user.id, "phone_number": user.phone_number},
    )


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
    _persist_event_to_audit_store(
        event_type="user.pin_reset",
        actor=actor,
        entity_type="user",
        entity_id=user.id,
        after_data={"user_id": user.id, "phone_number": user.phone_number},
    )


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
    _persist_event_to_audit_store(
        event_type="user.status_changed",
        actor=actor,
        entity_type="user",
        entity_id=user.id,
        before_data={"status": old_status},
        after_data={"status": new_status},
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
    _persist_event_to_audit_store(
        event_type="membership.created",
        actor=actor,
        entity_type="membership",
        entity_id=membership.id,
        institution_id=membership.institution_id,
        after_data={
            "membership_id": membership.id,
            "institution_id": membership.institution_id,
            "user_id": membership.user_id,
            "role": membership.role,
            "status": membership.status,
        },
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
    _persist_event_to_audit_store(
        event_type="membership.status_changed",
        actor=actor,
        entity_type="membership",
        entity_id=membership.id,
        institution_id=membership.institution_id,
        before_data={"status": old_status},
        after_data={"status": new_status},
    )


def log_otp_requested(challenge: Any, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="otp.requested",
        actor=actor,
        data={
            "challenge_id": str(challenge.id),
            "phone_number": challenge.phone_number,
            "purpose": challenge.purpose,
            "institution_id": getattr(challenge, "institution_id", None),
        },
    )
    # Notice: Raw OTP secret is strictly omitted from logs (PRD AUTH-002, AUTH-004)
    logger.info(
        "OTP requested: challenge=%s phone=%s purpose=%s",
        challenge.id,
        challenge.phone_number,
        challenge.purpose,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="otp.requested",
        actor=actor,
        entity_type="otp_challenge",
        entity_id=str(challenge.id),
        institution_id=getattr(challenge, "institution_id", None),
        after_data={
            "phone_number": challenge.phone_number,
            "purpose": challenge.purpose,
        },
    )


def log_otp_verified(challenge: Any, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="otp.verified",
        actor=actor,
        data={
            "challenge_id": str(challenge.id),
            "phone_number": challenge.phone_number,
            "purpose": challenge.purpose,
            "institution_id": getattr(challenge, "institution_id", None),
            "attempts": challenge.attempts,
        },
    )
    logger.info(
        "OTP verified: challenge=%s phone=%s purpose=%s attempts=%d",
        challenge.id,
        challenge.phone_number,
        challenge.purpose,
        challenge.attempts,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="otp.verified",
        actor=actor,
        entity_type="otp_challenge",
        entity_id=str(challenge.id),
        institution_id=getattr(challenge, "institution_id", None),
        after_data={
            "phone_number": challenge.phone_number,
            "purpose": challenge.purpose,
            "attempts": challenge.attempts,
        },
    )


def log_otp_failed(challenge: Any, reason: str, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="otp.failed",
        actor=actor,
        data={
            "challenge_id": str(challenge.id),
            "phone_number": challenge.phone_number,
            "purpose": challenge.purpose,
            "reason": reason,
            "attempts": challenge.attempts,
            "status": challenge.status,
        },
    )
    logger.warning(
        "OTP verification failed: challenge=%s phone=%s reason=%s attempts=%d status=%s",
        challenge.id,
        challenge.phone_number,
        reason,
        challenge.attempts,
        challenge.status,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="otp.failed",
        actor=actor,
        entity_type="otp_challenge",
        entity_id=str(challenge.id),
        institution_id=getattr(challenge, "institution_id", None),
        metadata={
            "reason": reason,
            "attempts": challenge.attempts,
            "status": challenge.status,
        },
    )


def log_membership_approved(membership: Any, actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="membership.approved",
        actor=actor,
        data={
            "membership_id": membership.id,
            "institution_id": membership.institution_id,
            "user_id": membership.user_id,
            "role": membership.role,
        },
    )
    logger.info(
        "Membership approved: id=%s user=%s inst=%s role=%s",
        membership.id,
        membership.user_id,
        membership.institution_id,
        membership.role,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="membership.approved",
        actor=actor,
        entity_type="membership",
        entity_id=membership.id,
        institution_id=membership.institution_id,
        after_data={
            "membership_id": membership.id,
            "role": membership.role,
        },
    )


def log_membership_rejected(membership: Any, reason: str = "", actor: Any | None = None) -> None:
    payload = _build_audit_payload(
        event_type="membership.rejected",
        actor=actor,
        data={
            "membership_id": membership.id,
            "institution_id": membership.institution_id,
            "user_id": membership.user_id,
            "role": membership.role,
            "reason": reason,
        },
    )
    logger.info(
        "Membership rejected: id=%s user=%s inst=%s reason=%s",
        membership.id,
        membership.user_id,
        membership.institution_id,
        reason,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="membership.rejected",
        actor=actor,
        entity_type="membership",
        entity_id=membership.id,
        institution_id=membership.institution_id,
        metadata={"reason": reason},
    )


def log_login_success(user: Any, ip_address: str | None = None, user_agent: str = "") -> None:
    payload = _build_audit_payload(
        event_type="auth.login.success",
        actor=user,
        data={
            "user_id": user.id,
            "phone_number": user.phone_number,
            "ip_address": ip_address,
            "user_agent": user_agent[:255] if user_agent else "",
        },
    )
    logger.info("Login succeeded: user=%s ip=%s", user.id, ip_address, extra=payload)
    _persist_event_to_audit_store(
        event_type="auth.login.success",
        actor=user,
        entity_type="user",
        entity_id=user.id,
        ip_address=ip_address,
        user_agent=user_agent,
    )


def log_login_failed(
    phone_number: str,
    reason: str,
    ip_address: str | None = None,
    attempts_remaining: int | None = None,
) -> None:
    payload = _build_audit_payload(
        event_type="auth.login.failed",
        actor=None,
        data={
            "phone_number": phone_number,
            "reason": reason,
            "ip_address": ip_address,
            "attempts_remaining": attempts_remaining,
        },
    )
    logger.warning(
        "Login failed: phone=%s reason=%s remaining=%s ip=%s",
        phone_number,
        reason,
        attempts_remaining,
        ip_address,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="auth.login.failed",
        actor=None,
        entity_type="auth",
        entity_id=phone_number,
        ip_address=ip_address,
        metadata={"reason": reason, "attempts_remaining": attempts_remaining},
    )


def log_account_locked(
    phone_number: str,
    lockout_duration_seconds: int,
    ip_address: str | None = None,
) -> None:
    payload = _build_audit_payload(
        event_type="auth.account.locked",
        actor=None,
        data={
            "phone_number": phone_number,
            "lockout_duration_seconds": lockout_duration_seconds,
            "ip_address": ip_address,
        },
    )
    logger.warning(
        "Account locked out: phone=%s duration=%ds ip=%s",
        phone_number,
        lockout_duration_seconds,
        ip_address,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="auth.account.locked",
        actor=None,
        entity_type="auth",
        entity_id=phone_number,
        ip_address=ip_address,
        metadata={"duration": lockout_duration_seconds},
    )


def log_token_refreshed(user: Any, jti: str) -> None:
    payload = _build_audit_payload(
        event_type="auth.token.refreshed",
        actor=user,
        data={
            "user_id": user.id,
            "jti": jti,
        },
    )
    logger.info("Token refreshed: user=%s jti=%s", user.id, jti[:8], extra=payload)
    _persist_event_to_audit_store(
        event_type="auth.token.refreshed",
        actor=user,
        entity_type="user",
        entity_id=user.id,
        metadata={"jti": jti},
    )


def log_token_revoked(user: Any | None, jti: str | None = None, reason: str = "logout") -> None:
    user_id = getattr(user, "id", None)
    payload = _build_audit_payload(
        event_type="auth.token.revoked",
        actor=user,
        data={
            "user_id": user_id,
            "jti": jti,
            "reason": reason,
        },
    )
    logger.info(
        "Token revoked: user=%s jti=%s reason=%s",
        user_id,
        jti[:8] if jti else None,
        reason,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="auth.token.revoked",
        actor=user,
        entity_type="user",
        entity_id=user_id,
        metadata={"jti": jti, "reason": reason},
    )


def log_replay_attack_detected(user: Any, jti: str, ip_address: str | None = None) -> None:
    payload = _build_audit_payload(
        event_type="auth.token.replay_detected",
        actor=user,
        data={
            "user_id": user.id,
            "jti": jti,
            "ip_address": ip_address,
        },
    )
    logger.error(
        "Token replay attack detected: user=%s jti=%s ip=%s",
        user.id,
        jti,
        ip_address,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="auth.token.replay_detected",
        actor=user,
        entity_type="user",
        entity_id=user.id,
        ip_address=ip_address,
        metadata={"jti": jti},
    )


def log_all_sessions_revoked(user: Any, reason: str = "security_event") -> None:
    payload = _build_audit_payload(
        event_type="auth.sessions.all_revoked",
        actor=user,
        data={
            "user_id": user.id,
            "reason": reason,
        },
    )
    logger.info("All user sessions revoked: user=%s reason=%s", user.id, reason, extra=payload)
    _persist_event_to_audit_store(
        event_type="auth.sessions.all_revoked",
        actor=user,
        entity_type="user",
        entity_id=user.id,
        metadata={"reason": reason},
    )


def log_leave_override(leave_request: Any, actor: Any, reason: str | None = None) -> None:
    """Audit log when a Head Teacher overrides a student leave decision (AUTHZ-008, PERM-T007)."""
    payload = _build_audit_payload(
        event_type="leave.student.override",
        actor=actor,
        data={
            "leave_request_id": getattr(leave_request, "id", None),
            "student_id": getattr(leave_request, "student_id", None),
            "institution_id": getattr(leave_request, "institution_id", None),
            "status": getattr(leave_request, "status", None),
            "reason": reason,
        },
    )
    logger.info(
        "Student leave decision overridden: leave_id=%s student_id=%s actor=%s",
        getattr(leave_request, "id", None),
        getattr(leave_request, "student_id", None),
        getattr(actor, "id", None),
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="leave.student.override",
        actor=actor,
        entity_type="leave_request",
        entity_id=getattr(leave_request, "id", None),
        institution_id=getattr(leave_request, "institution_id", None),
        after_data={
            "student_id": getattr(leave_request, "student_id", None),
            "status": getattr(leave_request, "status", None),
        },
        metadata={"reason": reason},
    )


def log_restricted_document_deleted(document: Any, actor: Any, reason: str | None = None) -> None:
    """Audit log when a restricted student document is permanently deleted (AUTHZ-008, PERM-T014)."""
    payload = _build_audit_payload(
        event_type="student_document.deleted",
        actor=actor,
        data={
            "document_id": getattr(document, "id", None),
            "student_id": getattr(document, "student_id", None),
            "institution_id": getattr(document, "institution_id", None),
            "title": getattr(document, "title", None),
            "reason": reason,
        },
    )
    logger.info(
        "Restricted student document deleted: doc_id=%s student_id=%s actor=%s",
        getattr(document, "id", None),
        getattr(document, "student_id", None),
        getattr(actor, "id", None),
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="student_document.deleted",
        actor=actor,
        entity_type="student_document",
        entity_id=getattr(document, "id", None),
        institution_id=getattr(document, "institution_id", None),
        before_data={
            "student_id": getattr(document, "student_id", None),
            "title": getattr(document, "title", None),
        },
        metadata={"reason": reason},
    )


def log_permission_denied(
    actor: Any,
    permission: str,
    institution: Any | None = None,
    target: Any | None = None,
    reason: str | None = None,
) -> None:
    """Audit log security-relevant permission denial events (AUTHZ-008)."""
    inst_id = getattr(institution, "id", institution)
    payload = _build_audit_payload(
        event_type="authz.permission_denied",
        actor=actor,
        data={
            "permission": permission,
            "institution_id": inst_id,
            "target": str(target) if target else None,
            "reason": reason,
        },
    )
    logger.warning(
        "Authorization permission denied: actor=%s perm=%s inst=%s reason=%s",
        getattr(actor, "id", None),
        permission,
        inst_id,
        reason,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="authz.permission_denied",
        actor=actor,
        entity_type="authorization",
        entity_id=str(target) if target else None,
        institution_id=inst_id,
        metadata={"permission": permission, "reason": reason},
    )


def log_guardian_created(guardian: Any, actor: Any | None = None) -> None:
    """Audit log creation of a guardian contact (M3.6, OCE-68)."""
    payload = _build_audit_payload(
        event_type="guardian.created",
        actor=actor,
        data={
            "guardian_id": str(getattr(guardian, "id", "")),
            "institution_id": getattr(guardian, "institution_id", None),
            "guardian_name": getattr(guardian, "name", ""),
            "phone_number": getattr(guardian, "phone_number", ""),
        },
    )
    logger.info(
        "Guardian created: id=%s inst=%s phone=%s name=%s",
        getattr(guardian, "id", ""),
        getattr(guardian, "institution_id", None),
        getattr(guardian, "phone_number", ""),
        getattr(guardian, "name", ""),
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="guardian.created",
        actor=actor,
        entity_type="guardian",
        entity_id=getattr(guardian, "id", None),
        institution_id=getattr(guardian, "institution_id", None),
        after_data={
            "guardian_name": getattr(guardian, "name", ""),
            "phone_number": getattr(guardian, "phone_number", ""),
        },
    )


def log_guardian_updated(
    guardian: Any, actor: Any | None = None, updated_fields: list[str] | None = None
) -> None:
    """Audit log update of a guardian contact (M3.6, OCE-68)."""
    payload = _build_audit_payload(
        event_type="guardian.updated",
        actor=actor,
        data={
            "guardian_id": str(getattr(guardian, "id", "")),
            "institution_id": getattr(guardian, "institution_id", None),
            "phone_number": getattr(guardian, "phone_number", ""),
            "updated_fields": updated_fields or [],
        },
    )
    logger.info(
        "Guardian updated: id=%s inst=%s fields=%s",
        getattr(guardian, "id", ""),
        getattr(guardian, "institution_id", None),
        updated_fields,
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="guardian.updated",
        actor=actor,
        entity_type="guardian",
        entity_id=getattr(guardian, "id", None),
        institution_id=getattr(guardian, "institution_id", None),
        metadata={"updated_fields": updated_fields or []},
    )


def log_guardian_deleted(guardian: Any, actor: Any | None = None) -> None:
    """Audit log deletion of a guardian contact (M3.6, OCE-68)."""
    payload = _build_audit_payload(
        event_type="guardian.deleted",
        actor=actor,
        data={
            "guardian_id": str(getattr(guardian, "id", "")),
            "institution_id": getattr(guardian, "institution_id", None),
            "phone_number": getattr(guardian, "phone_number", ""),
        },
    )
    logger.info(
        "Guardian deleted: id=%s inst=%s phone=%s",
        getattr(guardian, "id", ""),
        getattr(guardian, "institution_id", None),
        getattr(guardian, "phone_number", ""),
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="guardian.deleted",
        actor=actor,
        entity_type="guardian",
        entity_id=getattr(guardian, "id", None),
        institution_id=getattr(guardian, "institution_id", None),
        before_data={
            "phone_number": getattr(guardian, "phone_number", ""),
        },
    )


def log_student_guardian_linked(student_guardian: Any, actor: Any | None = None) -> None:
    """Audit log linking of a student to a guardian contact (M3.6, OCE-68)."""
    payload = _build_audit_payload(
        event_type="student_guardian.linked",
        actor=actor,
        data={
            "student_guardian_id": str(getattr(student_guardian, "id", "")),
            "institution_id": getattr(student_guardian, "institution_id", None),
            "student_id": getattr(student_guardian, "student_id", None),
            "guardian_id": str(getattr(student_guardian, "guardian_id", "")),
            "relationship": getattr(student_guardian, "relationship", ""),
            "is_primary": getattr(student_guardian, "is_primary", False),
            "can_receive_sms": getattr(student_guardian, "can_receive_sms", True),
        },
    )
    logger.info(
        "Student guardian linked: id=%s student=%s guardian=%s primary=%s sms=%s",
        getattr(student_guardian, "id", ""),
        getattr(student_guardian, "student_id", None),
        getattr(student_guardian, "guardian_id", ""),
        getattr(student_guardian, "is_primary", False),
        getattr(student_guardian, "can_receive_sms", True),
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="student_guardian.linked",
        actor=actor,
        entity_type="student_guardian",
        entity_id=getattr(student_guardian, "id", None),
        institution_id=getattr(student_guardian, "institution_id", None),
        after_data={
            "student_id": getattr(student_guardian, "student_id", None),
            "guardian_id": str(getattr(student_guardian, "guardian_id", "")),
            "relationship": getattr(student_guardian, "relationship", ""),
            "is_primary": getattr(student_guardian, "is_primary", False),
            "can_receive_sms": getattr(student_guardian, "can_receive_sms", True),
        },
    )


def log_student_guardian_unlinked(student_guardian_or_data: Any, actor: Any | None = None) -> None:
    """Audit log unlinking of a student from a guardian contact (M3.6, OCE-68)."""
    sg = student_guardian_or_data
    payload = _build_audit_payload(
        event_type="student_guardian.unlinked",
        actor=actor,
        data={
            "student_guardian_id": str(getattr(sg, "id", "")),
            "institution_id": getattr(sg, "institution_id", None),
            "student_id": getattr(sg, "student_id", None),
            "guardian_id": str(getattr(sg, "guardian_id", "")),
        },
    )
    logger.info(
        "Student guardian unlinked: id=%s student=%s guardian=%s",
        getattr(sg, "id", ""),
        getattr(sg, "student_id", None),
        getattr(sg, "guardian_id", ""),
        extra=payload,
    )
    _persist_event_to_audit_store(
        event_type="student_guardian.unlinked",
        actor=actor,
        entity_type="student_guardian",
        entity_id=getattr(sg, "id", None),
        institution_id=getattr(sg, "institution_id", None),
        before_data={
            "student_id": getattr(sg, "student_id", None),
            "guardian_id": str(getattr(sg, "guardian_id", "")),
        },
    )
