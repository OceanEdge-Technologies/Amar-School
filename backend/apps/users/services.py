"""Service layer for user identity, credentials, OTP verification, authentication, and membership lifecycle (OCE-64, OCE-65, OCE-66)."""

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.cache import cache
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from django.utils.translation import gettext_lazy as _

from apps.common.notifications.models import SMSDeliveryStatus, SMSMessage, SMSPurpose
from apps.common.notifications.services import (
    SMSDeliveryError,
    SMSRateLimitExceededError,
    SMSService,
)
from apps.institutions.cache import build_tenant_cache_key
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionStatus, InstitutionType

from .events import (
    log_account_locked,
    log_account_status_changed,
    log_all_sessions_revoked,
    log_guardian_created,
    log_guardian_deleted,
    log_guardian_updated,
    log_login_failed,
    log_login_success,
    log_membership_approved,
    log_membership_created,
    log_membership_rejected,
    log_membership_status_changed,
    log_otp_failed,
    log_otp_requested,
    log_otp_verified,
    log_pin_changed,
    log_pin_reset,
    log_replay_attack_detected,
    log_student_guardian_linked,
    log_student_guardian_unlinked,
    log_token_refreshed,
    log_token_revoked,
    log_user_registered,
)
from .exceptions import (
    AccountInactiveError,
    AccountLockedError,
    AccountPendingError,
    AuthenticationFailedError,
    InvalidTokenError,
    TokenExpiredError,
    TokenReplayError,
)
from .models import (
    AuthSession,
    Guardian,
    GuardianRelationship,
    InstitutionMembership,
    MembershipStatus,
    OTPChallenge,
    OTPDispatchState,
    OTPPurpose,
    OTPStatus,
    StudentGuardian,
    User,
    UserRole,
    UserStatus,
)
from .permissions import ALLOWED_INSTITUTION_ROLES
from .tokens import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_token,
)
from .validators import normalize_phone_number, validate_pin_strength


@transaction.atomic
def register_user(
    phone_number: str,
    pin: str,
    name: str = "",
    status: str = UserStatus.ACTIVE,
    actor: Any | None = None,
) -> User:
    """Register a new global user account with a validated phone and hashed PIN."""
    normalized_phone = normalize_phone_number(phone_number)
    validate_pin_strength(pin)

    if User.objects.filter(phone_number=normalized_phone).exists():
        raise ValidationError(_("An account with this phone number already exists."))

    user = User(
        phone_number=normalized_phone,
        name=name,
        status=status,
        is_active=(status == UserStatus.ACTIVE),
    )
    user.set_pin(pin)
    user.save()

    log_user_registered(user, actor=actor)
    return user


@transaction.atomic
def change_pin(user: User, old_pin: str, new_pin: str, actor: Any | None = None) -> None:
    """Change user PIN verifying existing credential first (AUTH-003, AUTH-004)."""
    if not user.check_pin(old_pin):
        raise ValidationError(_("Current PIN is incorrect."))

    if old_pin == new_pin:
        raise ValidationError(_("New PIN must be different from current PIN."))

    validate_pin_strength(new_pin)
    user.set_pin(new_pin)
    user.save(update_fields=["password", "updated_at"])

    revoke_all_user_sessions(user, reason="pin_changed")
    log_pin_changed(user, actor=actor)


@transaction.atomic
def reset_pin(user: User, new_pin: str, actor: Any | None = None) -> None:
    """Administrative or OTP-verified PIN reset (AUTH-003, AUTH-004)."""
    validate_pin_strength(new_pin)
    user.set_pin(new_pin)
    user.save(update_fields=["password", "updated_at"])

    revoke_all_user_sessions(user, reason="pin_reset")
    log_pin_reset(user, actor=actor)


@transaction.atomic
def update_account_status(user: User, new_status: str, actor: Any | None = None) -> User:
    """Safely transition user account status."""
    if new_status not in UserStatus.values:
        raise ValidationError(_(f"Invalid account status: {new_status}"))

    old_status = user.status
    if old_status == new_status:
        return user

    user.status = new_status
    user.is_active = new_status == UserStatus.ACTIVE
    user.save(update_fields=["status", "is_active", "updated_at"])

    if new_status != UserStatus.ACTIVE:
        revoke_all_user_sessions(user, reason="account_status_changed")

    log_account_status_changed(user, old_status=old_status, new_status=new_status, actor=actor)
    return user


LEADERSHIP_MEMBERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)
MEMBERSHIP_MANAGER_ROLES = (
    UserRole.HEAD_TEACHER,
    UserRole.COACHING_DIRECTOR,
    UserRole.AUTHORIZED_STAFF,
)


def validate_membership_role_assignment(
    *,
    institution: Institution,
    role: str,
    target_user: User | None = None,
    actor: Any | None = None,
) -> None:
    """Validate institution-type and actor authority for a membership role grant.

    Trusted internal callers may omit ``actor`` for seeding/registration flows. Any
    authenticated API caller must pass the acting user; leadership grants are then
    limited to leadership actors and self-elevation is denied.
    """
    allowed_roles = ALLOWED_INSTITUTION_ROLES.get(institution.institution_type, set())
    if role not in allowed_roles:
        raise ValidationError(
            {
                "role": _(
                    f"Role '{role}' is not permitted for a {institution.institution_type} institution."
                )
            }
        )

    if actor is None or not getattr(actor, "is_authenticated", False):
        return
    if getattr(actor, "is_superuser", False):
        return

    actor_membership = InstitutionMembership.all_objects.filter(
        user=actor,
        institution=institution,
        status=MembershipStatus.ACTIVE,
    ).first()
    if not actor_membership or actor_membership.role not in MEMBERSHIP_MANAGER_ROLES:
        raise PermissionDenied(
            _("You are not authorized to manage memberships in this institution.")
        )

    if role in LEADERSHIP_MEMBERSHIP_ROLES:
        if actor_membership.role not in LEADERSHIP_MEMBERSHIP_ROLES:
            raise PermissionDenied(_("Only institutional leadership may grant a leadership role."))
        if target_user is not None and int(target_user.id) == int(actor.id):
            raise PermissionDenied(_("You cannot change your own leadership membership."))


@transaction.atomic
def add_institution_membership(
    user: User,
    institution: Institution,
    role: str,
    is_primary: bool = False,
    status: str = MembershipStatus.ACTIVE,
    actor: Any | None = None,
) -> InstitutionMembership:
    """Create an institution membership for a user under explicit tenant context (FR-004, TEN-004)."""
    if role not in UserRole.values:
        raise ValidationError(_(f"Invalid role: {role}"))

    if status not in MembershipStatus.values:
        raise ValidationError(_(f"Invalid membership status: {status}"))

    validate_membership_role_assignment(
        institution=institution,
        role=role,
        target_user=user,
        actor=actor,
    )

    with tenant_context(institution.id):
        existing = InstitutionMembership.objects.filter(
            institution=institution, user=user, role=role
        ).first()
        if existing:
            raise ValidationError(_(f"User already has a {role} membership in {institution.name}."))

        if is_primary:
            # Unset existing primary memberships for this user
            InstitutionMembership.all_objects.filter(user=user, is_primary=True).update(
                is_primary=False
            )

        membership = InstitutionMembership.objects.create(
            institution=institution,
            user=user,
            role=role,
            status=status,
            is_primary=is_primary,
        )

    log_membership_created(membership, actor=actor)
    return membership


@transaction.atomic
def update_membership_status(
    membership: InstitutionMembership, new_status: str, actor: Any | None = None
) -> InstitutionMembership:
    """Transition membership status (ACTIVE, SUSPENDED, INACTIVE)."""
    if new_status not in MembershipStatus.values:
        raise ValidationError(_(f"Invalid membership status: {new_status}"))

    if actor is not None:
        check_can_manage_memberships(actor, membership.institution)

    old_status = membership.status
    if old_status == new_status:
        return membership

    membership.status = new_status
    membership.save(update_fields=["status", "updated_at"])

    log_membership_status_changed(
        membership, old_status=old_status, new_status=new_status, actor=actor
    )
    return membership


@dataclass
class OTPRequestResult:
    """Outcome of an idempotent OTP request/resend operation."""

    challenge: OTPChallenge
    raw_code: str = ""
    dispatched: bool = False
    reused: bool = False
    exhausted: bool = False
    failed: bool = False
    cooldown_remaining: int = 0
    error_code: str = ""
    error_message: str = ""


def _otp_derivation_secret() -> bytes:
    """Return the server-side secret used to derive resendable OTP codes."""
    secret = (
        getattr(settings, "OTP_DERIVATION_SECRET", "")
        or getattr(settings, "SECRET_KEY", "")
        or "amar-school-otp"
    )
    return str(secret).encode("utf-8")


def _derive_otp_code(nonce: str, phone_number: str, purpose: str) -> str:
    """Derive a stable 6-digit OTP from a random nonce without storing plaintext."""
    payload = f"{nonce}:{phone_number}:{purpose}".encode()
    digest = hmac.new(_otp_derivation_secret(), payload, hashlib.sha256).digest()
    return f"{int.from_bytes(digest[:8], 'big') % 1_000_000:06d}"


def _otp_brand_name(challenge: OTPChallenge) -> str:
    institution = challenge.institution
    if institution and institution.name:
        return institution.name.strip()
    return "Amar School"


def _dispatch_state_for_sms(status: str) -> str:
    if status == SMSDeliveryStatus.DELIVERED:
        return OTPDispatchState.DELIVERED
    if status == SMSDeliveryStatus.QUEUED:
        return OTPDispatchState.SUBMITTED
    if status == SMSDeliveryStatus.REJECTED:
        return OTPDispatchState.REJECTED
    return OTPDispatchState.FAILED


def _dispatch_otp_challenge(
    challenge: OTPChallenge,
    *,
    actor: Any | None = None,
) -> tuple[bool, str]:
    """Send the challenge's derived OTP and record it in the SMS ledger.

    Returns ``(success, error_code)``. The plaintext code never enters the
    database, logs, or audit trail — only the provider receives it.
    """
    code = _derive_otp_code(challenge.otp_nonce, challenge.phone_number, challenge.purpose)
    message_text = f"Your {_otp_brand_name(challenge)} OTP is {code}"
    now = timezone.now()

    try:
        sms_record = SMSService.send_single_sms(
            recipient_phone=challenge.phone_number,
            message_text=message_text,
            purpose=SMSPurpose.OTP,
            # Authentication OTPs are platform-wide; do not expose them in a tenant's SMS log.
            institution=None,
            sent_by_user=actor if getattr(actor, "is_authenticated", False) else None,
        )
    except (SMSRateLimitExceededError, SMSDeliveryError, ValidationError) as exc:
        challenge.dispatch_state = OTPDispatchState.FAILED
        challenge.last_dispatch_at = now
        challenge.last_error_code = "SMS_DISPATCH_BLOCKED"
        challenge.save(
            update_fields=[
                "dispatch_state",
                "last_dispatch_at",
                "last_error_code",
                "updated_at",
            ]
        )
        return False, str(exc)

    challenge.last_sms_message = sms_record
    challenge.last_dispatch_at = now
    challenge.dispatch_state = _dispatch_state_for_sms(sms_record.status)
    challenge.last_error_code = sms_record.error_code or ""
    challenge.save(
        update_fields=[
            "last_sms_message",
            "last_dispatch_at",
            "dispatch_state",
            "last_error_code",
            "updated_at",
        ]
    )

    success = sms_record.status in (SMSDeliveryStatus.QUEUED, SMSDeliveryStatus.DELIVERED)
    return success, "" if success else (sms_record.error_code or "SMS_DISPATCH_FAILED")


def _create_otp_challenge_record(
    *,
    normalized_phone: str,
    purpose: str,
    institution: Institution | None,
    metadata: dict | None,
) -> tuple[OTPChallenge, str]:
    """Create a fresh challenge with a random nonce and derived OTP."""
    now = timezone.now()
    lifetime_seconds = int(getattr(settings, "OTP_MAX_TOTAL_LIFETIME_SECONDS", 900))
    max_attempts = int(getattr(settings, "OTP_MAX_ATTEMPTS", 5))

    # Invalidate any prior pending challenges for this phone and purpose.
    OTPChallenge.objects.filter(
        phone_number=normalized_phone,
        purpose=purpose,
        status=OTPStatus.PENDING,
    ).update(status=OTPStatus.INVALIDATED)

    nonce = secrets.token_hex(32)
    code = _derive_otp_code(nonce, normalized_phone, purpose)

    challenge = OTPChallenge.objects.create(
        phone_number=normalized_phone,
        purpose=purpose,
        otp_hash=make_password(code),
        otp_nonce=nonce,
        status=OTPStatus.PENDING,
        attempts=0,
        max_attempts=max_attempts,
        expires_at=now + timedelta(seconds=lifetime_seconds),
        resend_available_at=now
        + timedelta(seconds=int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 300))),
        institution=institution,
        metadata=metadata or {},
        send_count=0,
        dispatch_state=OTPDispatchState.PENDING,
    )
    return challenge, code


def create_otp_challenge(
    phone_number: str,
    purpose: str,
    institution: Institution | None = None,
    metadata: dict | None = None,
    actor: Any | None = None,
) -> tuple[OTPChallenge, str]:
    """Create a new OTP challenge and dispatch it via the SMS ledger.

    This is the strict, always-new-challenge path used by internal callers and
    tests. The public API uses :func:`request_otp_challenge` so repeat requests
    reuse the same code instead of invalidating a delayed SMS.
    """
    normalized_phone = normalize_phone_number(phone_number)

    if purpose not in OTPPurpose.values:
        raise ValidationError(_(f"Invalid OTP purpose: {purpose}"))

    now = timezone.now()

    # Preserve the strict cooldown contract for direct/internal callers.
    recent = (
        OTPChallenge.objects.filter(
            phone_number=normalized_phone,
            purpose=purpose,
            resend_available_at__gt=now,
        )
        .order_by("-created_at")
        .first()
    )
    if recent:
        wait_seconds = max(1, int((recent.resend_available_at - now).total_seconds()))
        raise ValidationError(
            _(f"Please wait {wait_seconds} seconds before requesting a new verification code.")
        )

    challenge, code = _create_otp_challenge_record(
        normalized_phone=normalized_phone,
        purpose=purpose,
        institution=institution,
        metadata=metadata,
    )

    success, _error_code = _dispatch_otp_challenge(challenge, actor=actor)
    if not success:
        challenge.status = OTPStatus.INVALIDATED
        challenge.save(update_fields=["status", "updated_at"])
        raise ValidationError(_("Failed to deliver SMS verification code. Please try again."))

    log_otp_requested(challenge, actor=actor)
    return challenge, code


@transaction.atomic
def request_otp_challenge(
    phone_number: str,
    purpose: str,
    institution: Institution | None = None,
    challenge_id: str | None = None,
    metadata: dict | None = None,
    actor: Any | None = None,
) -> OTPRequestResult:
    """Idempotent OTP request/resend used by the public API.

    - Repeat requests inside the cooldown return the existing challenge and code.
    - A resend after the cooldown re-sends the *same* code and extends validity.
    - After ``OTP_MAX_SEND_ATTEMPTS`` accepted sends, no further SMS is dispatched.
    """
    normalized_phone = normalize_phone_number(phone_number)

    if purpose not in OTPPurpose.values:
        raise ValidationError(_(f"Invalid OTP purpose: {purpose}"))

    now = timezone.now()
    challenge: OTPChallenge | None = None

    if challenge_id:
        challenge = (
            OTPChallenge.objects.select_for_update()
            .filter(id=challenge_id, phone_number=normalized_phone, purpose=purpose)
            .first()
        )
    if challenge is None:
        challenge = (
            OTPChallenge.objects.select_for_update()
            .filter(phone_number=normalized_phone, purpose=purpose)
            .order_by("-created_at")
            .first()
        )

    if (
        challenge
        and challenge.status == OTPStatus.PENDING
        and not challenge.is_expired()
        and challenge.otp_nonce
    ):
        code = _derive_otp_code(challenge.otp_nonce, challenge.phone_number, challenge.purpose)
        max_send_attempts = int(getattr(settings, "OTP_MAX_SEND_ATTEMPTS", 3))

        if challenge.send_count >= max_send_attempts:
            return OTPRequestResult(
                challenge=challenge,
                raw_code=code,
                reused=True,
                exhausted=True,
                cooldown_remaining=0,
            )

        cooldown_remaining = max(0, int((challenge.resend_available_at - now).total_seconds()))
        if cooldown_remaining > 0:
            return OTPRequestResult(
                challenge=challenge,
                raw_code=code,
                reused=True,
                dispatched=False,
                cooldown_remaining=cooldown_remaining,
            )

        success, error_code = _dispatch_otp_challenge(challenge, actor=actor)
        if success:
            challenge.send_count += 1
            cooldown_seconds = int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 300))
            challenge.resend_available_at = now + timedelta(seconds=cooldown_seconds)
            challenge.save(
                update_fields=[
                    "send_count",
                    "resend_available_at",
                    "updated_at",
                ]
            )
            log_otp_requested(challenge, actor=actor)
            return OTPRequestResult(
                challenge=challenge,
                raw_code=code,
                dispatched=True,
                reused=True,
                cooldown_remaining=cooldown_seconds,
            )

        retry_seconds = int(getattr(settings, "OTP_PROVIDER_FAILURE_RETRY_SECONDS", 10))
        challenge.resend_available_at = now + timedelta(seconds=retry_seconds)
        challenge.save(update_fields=["resend_available_at", "updated_at"])
        return OTPRequestResult(
            challenge=challenge,
            raw_code=code,
            reused=True,
            failed=True,
            cooldown_remaining=retry_seconds,
            error_code=error_code,
        )

    # No usable pending challenge: create a fresh one.
    challenge, code = _create_otp_challenge_record(
        normalized_phone=normalized_phone,
        purpose=purpose,
        institution=institution,
        metadata=metadata,
    )
    success, error_code = _dispatch_otp_challenge(challenge, actor=actor)
    cooldown_seconds = int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 300))

    if success:
        challenge.send_count = 1
        challenge.save(update_fields=["send_count", "updated_at"])
        log_otp_requested(challenge, actor=actor)
        return OTPRequestResult(
            challenge=challenge,
            raw_code=code,
            dispatched=True,
            cooldown_remaining=cooldown_seconds,
        )

    retry_seconds = int(getattr(settings, "OTP_PROVIDER_FAILURE_RETRY_SECONDS", 10))
    challenge.resend_available_at = now + timedelta(seconds=retry_seconds)
    challenge.save(update_fields=["resend_available_at", "updated_at"])
    return OTPRequestResult(
        challenge=challenge,
        raw_code=code,
        failed=True,
        cooldown_remaining=retry_seconds,
        error_code=error_code,
    )


def _latest_sms_for_challenge(challenge: OTPChallenge) -> SMSMessage | None:
    """Fetch the linked SMS ledger row through the unscoped manager."""
    if not challenge.last_sms_message_id:
        return None
    return SMSMessage.all_objects.filter(id=challenge.last_sms_message_id).first()


def get_otp_delivery_state(challenge: OTPChallenge) -> str:
    """Return the honest provider-level delivery state for a challenge."""
    sms = _latest_sms_for_challenge(challenge)
    if sms is None:
        return OTPDispatchState.PENDING

    if sms.status == SMSDeliveryStatus.DELIVERED:
        return OTPDispatchState.DELIVERED
    if sms.status == SMSDeliveryStatus.REJECTED:
        return OTPDispatchState.REJECTED
    if sms.status == SMSDeliveryStatus.FAILED:
        return OTPDispatchState.FAILED

    stuck_seconds = int(getattr(settings, "OTP_DELIVERY_STUCK_SECONDS", 120))
    accepted_at = sms.sent_at or challenge.last_dispatch_at
    if accepted_at and (timezone.now() - accepted_at).total_seconds() > stuck_seconds:
        return OTPDispatchState.UNCONFIRMED
    return OTPDispatchState.SUBMITTED


def get_otp_status_payload(challenge: OTPChallenge) -> dict[str, Any]:
    """Build a safe, user-facing status payload for an OTP challenge."""
    now = timezone.now()
    expires_in = max(0, int((challenge.expires_at - now).total_seconds()))
    cooldown_remaining = max(0, int((challenge.resend_available_at - now).total_seconds()))
    max_send_attempts = int(getattr(settings, "OTP_MAX_SEND_ATTEMPTS", 3))
    is_pending = challenge.status == OTPStatus.PENDING and not challenge.is_expired()

    sms = _latest_sms_for_challenge(challenge)
    confirmed_by = None
    if sms and isinstance(sms.metadata, dict):
        confirmed_by = sms.metadata.get("delivery_confirmed_by")

    return {
        "challenge_status": challenge.status,
        "delivery_state": get_otp_delivery_state(challenge),
        "provider": sms.provider if sms else "",
        "accepted_at": sms.sent_at if sms else None,
        "delivered_at": sms.delivered_at if sms else None,
        "confirmed_by": confirmed_by,
        "error_code": sms.error_code if sms else challenge.last_error_code,
        "expires_in_seconds": expires_in,
        "cooldown_remaining_seconds": cooldown_remaining,
        "send_attempts": challenge.send_count,
        "max_send_attempts": max_send_attempts,
        "can_resend": bool(
            is_pending and challenge.send_count < max_send_attempts and cooldown_remaining <= 0
        ),
        "attempts_exhausted": bool(is_pending and challenge.send_count >= max_send_attempts),
    }


def mark_otp_delivery_confirmed(challenge: OTPChallenge) -> None:
    """Mark the latest OTP SMS delivered after the user proves possession of the code."""
    now = timezone.now()
    sms = _latest_sms_for_challenge(challenge)
    if sms:
        metadata = dict(sms.metadata or {})
        metadata["delivery_confirmed_by"] = "user_verification"
        metadata["delivery_confirmed_at"] = now.isoformat()
        delivered_at = sms.delivered_at or now
        SMSMessage.all_objects.filter(id=sms.id).update(
            status=SMSDeliveryStatus.DELIVERED,
            delivered_at=delivered_at,
            metadata=metadata,
            updated_at=now,
        )
        sms.status = SMSDeliveryStatus.DELIVERED
        sms.delivered_at = delivered_at
        sms.metadata = metadata

    if challenge.dispatch_state != OTPDispatchState.DELIVERED:
        challenge.dispatch_state = OTPDispatchState.DELIVERED
        challenge.save(update_fields=["dispatch_state", "updated_at"])


def verify_otp_challenge(
    phone_number: str,
    purpose: str,
    otp_code: str,
    challenge_id: str | None = None,
    actor: Any | None = None,
) -> tuple[OTPChallenge, str]:
    """Verify submitted OTP code against active challenge.

    Returns:
        tuple[OTPChallenge, str]: (verified_challenge, single_use_verification_token)
    """
    normalized_phone = normalize_phone_number(phone_number)

    if not otp_code or not isinstance(otp_code, str):
        raise ValidationError(_("Verification code is required."))

    clean_code = otp_code.strip()
    if not clean_code.isdigit() or len(clean_code) != 6:
        raise ValidationError(_("Verification code must be a 6-digit number."))

    err_to_raise = None
    token = None

    # Row-level locking to prevent race conditions on attempts or replay attacks
    with transaction.atomic():
        qs = OTPChallenge.objects.select_for_update()
        if challenge_id:
            challenge = qs.filter(
                id=challenge_id,
                phone_number=normalized_phone,
                purpose=purpose,
            ).first()
        else:
            challenge = (
                qs.filter(
                    phone_number=normalized_phone,
                    purpose=purpose,
                )
                .order_by("-created_at")
                .first()
            )

        if not challenge:
            raise ValidationError(_("No verification challenge found for this phone number."))

        # Check status transitions and replay prevention
        if challenge.status == OTPStatus.VERIFIED:
            log_otp_failed(challenge, reason="REPLAY_ALREADY_VERIFIED", actor=actor)
            raise ValidationError(_("This verification code has already been used."))

        if challenge.status == OTPStatus.FAILED_MAX_ATTEMPTS:
            log_otp_failed(challenge, reason="LOCKED_MAX_ATTEMPTS", actor=actor)
            raise ValidationError(
                _("Maximum verification attempts exceeded. Please request a new code.")
            )

        if challenge.status != OTPStatus.PENDING:
            raise ValidationError(
                _("This verification challenge is no longer valid. Please request a new code.")
            )

        # Check expiration
        if challenge.is_expired():
            challenge.status = OTPStatus.EXPIRED
            challenge.save(update_fields=["status", "updated_at"])
            err_to_raise = (
                "EXPIRED",
                _("Verification code has expired. Please request a new code."),
            )
        elif challenge.attempts >= challenge.max_attempts:
            challenge.status = OTPStatus.FAILED_MAX_ATTEMPTS
            challenge.save(update_fields=["status", "updated_at"])
            err_to_raise = (
                "MAX_ATTEMPTS_EXCEEDED",
                _("Maximum verification attempts exceeded. Please request a new code."),
            )
        else:
            challenge.attempts += 1
            is_correct = check_password(clean_code, challenge.otp_hash)

            if not is_correct:
                if challenge.attempts >= challenge.max_attempts:
                    challenge.status = OTPStatus.FAILED_MAX_ATTEMPTS
                    challenge.save(update_fields=["attempts", "status", "updated_at"])
                    err_to_raise = (
                        "MAX_ATTEMPTS_REACHED",
                        _(
                            "Invalid verification code. Maximum attempts reached. Please request a new code."
                        ),
                    )
                else:
                    challenge.save(update_fields=["attempts", "updated_at"])
                    remaining = challenge.max_attempts - challenge.attempts
                    err_to_raise = (
                        "INCORRECT_CODE",
                        _(f"Invalid verification code. {remaining} attempt(s) remaining."),
                    )
            else:
                challenge.status = OTPStatus.VERIFIED
                challenge.verified_at = timezone.now()
                token = secrets.token_urlsafe(32)
                challenge.verification_token = token
                challenge.save(
                    update_fields=[
                        "status",
                        "verified_at",
                        "verification_token",
                        "attempts",
                        "updated_at",
                    ]
                )

    if err_to_raise:
        reason, message = err_to_raise
        log_otp_failed(challenge, reason=reason, actor=actor)
        raise ValidationError(message)

    mark_otp_delivery_confirmed(challenge)
    log_otp_verified(challenge, actor=actor)
    return challenge, token


@transaction.atomic
def consume_verification_token(
    phone_number: str,
    purpose: str,
    verification_token: str,
) -> OTPChallenge:
    """Consume a single-use verification token to prevent replay attacks."""
    normalized_phone = normalize_phone_number(phone_number)

    if not verification_token or not isinstance(verification_token, str):
        raise ValidationError(_("Verification token is required."))

    token_expiry_seconds = getattr(settings, "OTP_TOKEN_EXPIRY_SECONDS", 900)
    cutoff = timezone.now() - timedelta(seconds=token_expiry_seconds)

    challenge = (
        OTPChallenge.objects.select_for_update()
        .filter(
            phone_number=normalized_phone,
            purpose=purpose,
            verification_token=verification_token.strip(),
            status=OTPStatus.VERIFIED,
            verified_at__gte=cutoff,
        )
        .first()
    )

    if not challenge:
        raise ValidationError(_("Invalid or expired verification token. Please verify again."))

    # Invalidate token upon single use
    challenge.status = OTPStatus.INVALIDATED
    challenge.verification_token = ""
    challenge.save(update_fields=["status", "verification_token", "updated_at"])
    return challenge


_JOIN_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def _institution_code_for(name: str, institution_type: str) -> str:
    """Generate a unique, URL-safe institution code from a display name."""
    base = slugify(name)[:40].strip("-")
    if not base:
        prefix = "sch" if institution_type == InstitutionType.SCHOOL else "coa"
        for _ in range(20):
            candidate = f"{prefix}-{secrets.token_hex(3)}"
            if not Institution.objects.filter(code=candidate).exists():
                return candidate
        base = prefix

    candidate = base
    suffix = 2
    while Institution.objects.filter(code=candidate).exists():
        tail = f"-{suffix}"
        candidate = f"{base[: 50 - len(tail)]}{tail}"
        suffix += 1
    return candidate


def generate_institution_join_code(name: str, institution_type: str) -> str:
    """Generate a readable, non-guessable join code for a newly created institution."""
    slug = slugify(name)[:16].strip("-")
    prefix = slug or ("sch" if institution_type == InstitutionType.SCHOOL else "coa")
    token_len = 4 if slug else 6
    while True:
        suffix = "".join(secrets.choice(_JOIN_CODE_ALPHABET) for _ in range(token_len))
        candidate = f"{prefix[: 50 - token_len - 1]}-{suffix}"
        if not Institution.objects.filter(code=candidate).exists():
            return candidate


def _leadership_role_for(institution_type: str) -> str:
    if institution_type == InstitutionType.COACHING_CENTER:
        return UserRole.COACHING_DIRECTOR
    return UserRole.HEAD_TEACHER


@transaction.atomic
def register_user_with_otp(
    phone_number: str,
    pin: str,
    name: str = "",
    verification_token: str | None = None,
    otp_code: str | None = None,
    challenge_id: str | None = None,
    institution_id: int | None = None,
    role: str = UserRole.STUDENT,
    actor: Any | None = None,
    mode: str = "",
    institution_name: str = "",
    institution_type: str = InstitutionType.SCHOOL,
    institution_code: str = "",
    class_code: str = "",
    name_bn: str = "",
    name_en: str = "",
    logo: Any | None = None,
    eiin_or_reg_no: str = "",
    contact_phone: str = "",
    contact_email: str = "",
    address: str = "",
    plan_id: Any | None = None,
    plan_code: str = "",
) -> tuple[User, InstitutionMembership | None]:
    """Register a verified user and either create or join an institution.

    ``mode="create"`` with an ``institution_name`` creates the institution
    immediately and makes the registrant its active Head Teacher (school) or
    Coaching Director (coaching center). Without a name the account is created
    alone and the institution is created in the onboarding step after login.
    ``mode="join"`` joins the institution identified by ``institution_code``
    (or a legacy ``institution_id``) with an active membership.
    """
    normalized_phone = normalize_phone_number(phone_number)
    is_create = mode == "create"
    display_name = name.strip() or name_bn.strip() or name_en.strip()

    # 1. Verify credentials and consume OTP for every self-registration role
    if verification_token:
        consume_verification_token(
            phone_number=normalized_phone,
            purpose=OTPPurpose.REGISTRATION,
            verification_token=verification_token,
        )
    elif otp_code:
        challenge, token = verify_otp_challenge(
            phone_number=normalized_phone,
            purpose=OTPPurpose.REGISTRATION,
            otp_code=otp_code,
            challenge_id=challenge_id,
            actor=actor,
        )
        consume_verification_token(
            phone_number=normalized_phone,
            purpose=OTPPurpose.REGISTRATION,
            verification_token=token,
        )
    else:
        raise ValidationError(
            _("Either verification_token or otp_code is required for registration.")
        )

    # 2. Check if user already exists
    if User.objects.filter(phone_number=normalized_phone).exists():
        raise ValidationError(
            {"phone_number": _("An account with this phone number already exists.")}
        )

    if is_create:
        if institution_type not in InstitutionType.values:
            raise ValidationError({"institution_type": _("Unsupported institution type.")})
        if institution_name.strip():
            expected_role = _leadership_role_for(institution_type)
            if role in LEADERSHIP_MEMBERSHIP_ROLES and role != expected_role:
                raise ValidationError(
                    {
                        "role": _(
                            "The creator of a new institution must register as its "
                            "Head Teacher or Coaching Director."
                        )
                    }
                )
            role = expected_role
        elif role not in LEADERSHIP_MEMBERSHIP_ROLES:
            raise ValidationError(
                {"role": _("Head Teacher or Coaching Director role is required.")}
            )

    # 3. Validate target institution / class early when joining by code or ID.
    target_institution = None
    target_class = None
    if not is_create:
        clean_class_code = class_code.strip().lower()
        clean_institution_code = institution_code.strip().lower()

        if clean_class_code:
            from apps.academic.constants import EnrollmentStatus
            from apps.academic.models import AcademicClass, Enrollment

            if role != UserRole.STUDENT:
                raise ValidationError({"role": _("Only students may join using a Class Code.")})

            target_class = (
                AcademicClass.all_objects.select_related("institution", "academic_year")
                .filter(join_code__iexact=clean_class_code)
                .first()
            )
            if target_class is None or not target_class.is_active:
                raise ValidationError(
                    {"class_code": _("No active class found with this class code.")}
                )
            target_institution = target_class.institution
            if target_class.capacity:
                enrolled_count = Enrollment.all_objects.filter(
                    institution=target_institution,
                    class_grade=target_class,
                    status=EnrollmentStatus.ACTIVE,
                ).count()
                if enrolled_count >= target_class.capacity:
                    raise ValidationError(
                        {"class_code": _("This class has reached its maximum student capacity.")}
                    )
        elif clean_institution_code:
            if mode == "join" and role == UserRole.STUDENT:
                raise ValidationError(
                    {"class_code": _("Students must join using a Class Code, not the school code.")}
                )
            target_institution = Institution.objects.filter(
                code__iexact=clean_institution_code
            ).first()
            if target_institution is None:
                raise ValidationError(
                    {"institution_code": _("No institution found with this join code.")}
                )
        elif institution_id:
            try:
                target_institution = Institution.objects.get(id=institution_id)
            except Institution.DoesNotExist:
                raise ValidationError(
                    _(f"Institution with ID {institution_id} does not exist.")
                ) from None

        if target_institution is not None:
            if target_institution.status != InstitutionStatus.ACTIVE:
                raise ValidationError(
                    {
                        "institution_code": _(
                            "This institution is not active yet. Please contact your head teacher."
                        )
                    }
                )
            if (
                target_institution.institution_type == InstitutionType.COACHING_CENTER
                and role != UserRole.STUDENT
            ):
                raise ValidationError(
                    {"role": _("Coaching centers only allow students to join with a code.")}
                )
            if role not in (
                UserRole.TEACHER,
                UserRole.AUTHORIZED_STAFF,
                UserRole.STUDENT,
            ):
                raise ValidationError(
                    {
                        "role": _(
                            "Only teachers, staff and students may join an existing institution."
                        )
                    }
                )

    # 4. Create the global account. OTP verification makes the account usable;
    # tenant access is still governed by membership status.
    user = User(
        phone_number=normalized_phone,
        name=display_name,
        status=UserStatus.ACTIVE,
        is_active=True,
    )
    user.set_pin(pin)
    user.save()
    log_user_registered(user, actor=actor)

    # 5a. Self-service institution creation: creator becomes active leadership.
    # Without an institution name the leadership account is created on its own;
    # the institution is created later during onboarding.
    if is_create:
        if not institution_name.strip():
            if role not in LEADERSHIP_MEMBERSHIP_ROLES:
                raise ValidationError(
                    {"role": _("Head Teacher or Coaching Director role is required.")}
                )
            return user, None

        from datetime import date

        from apps.academic.constants import AcademicYearStatus
        from apps.academic.models import AcademicYear
        from apps.subscriptions.services import SubscriptionService

        selected_plan = SubscriptionService.resolve_onboarding_plan(
            institution_type=institution_type,
            plan_id=plan_id,
            plan_code=plan_code,
        )

        requested_code = slugify(institution_code) if institution_code else ""
        if requested_code and Institution.objects.filter(code=requested_code).exists():
            raise ValidationError(
                {"institution_code": _("An institution with this code already exists.")}
            )

        requires_payment = bool(selected_plan is not None and selected_plan.price_amount > 0)
        institution = Institution.objects.create(
            name=institution_name.strip(),
            code=requested_code or _institution_code_for(institution_name, institution_type),
            institution_type=institution_type,
            status=InstitutionStatus.PENDING if requires_payment else InstitutionStatus.ACTIVE,
            logo=logo,
            eiin_or_reg_no=eiin_or_reg_no.strip(),
            contact_phone=contact_phone.strip() or normalized_phone,
            contact_email=contact_email.strip(),
            address=address.strip(),
            created_by=user,
        )
        with tenant_context(institution.id):
            membership = add_institution_membership(
                user=user,
                institution=institution,
                role=role,
                status=MembershipStatus.ACTIVE,
                is_primary=True,
                actor=None,
            )
            year = timezone.localdate().year
            AcademicYear.objects.create(
                institution=institution,
                name=str(year),
                code=f"ay-{year}",
                start_date=date(year, 1, 1),
                end_date=date(year, 12, 31),
                status=AcademicYearStatus.ACTIVE,
                is_active=True,
            )
            if requires_payment and selected_plan is not None:
                SubscriptionService.create_pending_payment(
                    institution=institution,
                    plan=selected_plan,
                    actor_user=user,
                )
            elif selected_plan is not None:
                SubscriptionService.assign_plan(
                    institution=institution,
                    plan=selected_plan,
                    actor_user=user,
                    note="Selected during registration",
                )
        return user, membership

    # 5b. Join an institution with its join code (or a legacy institution id).
    # Code joins are active immediately; there is no approval step.
    membership = None
    if target_institution is not None:
        with tenant_context(target_institution.id):
            membership = add_institution_membership(
                user=user,
                institution=target_institution,
                role=role,
                status=MembershipStatus.ACTIVE,
                is_primary=True,
                actor=None,
            )

            resolved_name_bn = name_bn.strip() or display_name or user.phone_number
            resolved_name_en = name_en.strip() or display_name or user.phone_number

            # Provision role profiles so code-joined teachers and students appear
            # in their directories immediately.
            if role == UserRole.TEACHER:
                from apps.teachers.models import TeacherProfile

                TeacherProfile.all_objects.get_or_create(
                    institution=target_institution,
                    membership=membership,
                    defaults={
                        "name_bn": resolved_name_bn,
                        "name_en": resolved_name_en,
                        "designation": "Teacher",
                    },
                )
            elif role == UserRole.STUDENT:
                from apps.academic.models import AcademicYear
                from apps.academic.services import EnrollmentService
                from apps.students.constants import StudentStatus
                from apps.students.models import StudentProfile
                from apps.subscriptions.services import SubscriptionService

                SubscriptionService.check_student_limit(target_institution)
                StudentProfile.all_objects.get_or_create(
                    institution=target_institution,
                    user=user,
                    defaults={
                        "membership": membership,
                        "student_id": f"ST-{timezone.localdate().year}-{membership.id}",
                        "name_bn": resolved_name_bn,
                        "name_en": resolved_name_en,
                        "contact_phone": user.phone_number,
                        "status": StudentStatus.ACTIVE,
                    },
                )
                if target_class is not None:
                    enroll_year = (
                        target_class.academic_year
                        or AcademicYear.all_objects.filter(
                            institution=target_institution, is_active=True
                        ).first()
                    )
                    if enroll_year is not None:
                        EnrollmentService.enroll_student(
                            target_institution,
                            student=user,
                            academic_year=enroll_year,
                            class_grade=target_class,
                            start_date=timezone.localdate(),
                            actor_user=user,
                        )

    return user, membership


@transaction.atomic
def reset_pin_with_otp(
    phone_number: str,
    new_pin: str,
    verification_token: str | None = None,
    otp_code: str | None = None,
    challenge_id: str | None = None,
    actor: Any | None = None,
) -> User:
    """Reset user PIN after verifying OTP (AUTH-003, AUTH-004)."""
    normalized_phone = normalize_phone_number(phone_number)

    try:
        user = User.objects.get(phone_number=normalized_phone)
    except User.DoesNotExist:
        raise ValidationError(_("No account found with this phone number.")) from None

    if verification_token:
        consume_verification_token(
            phone_number=normalized_phone,
            purpose=OTPPurpose.PIN_RESET,
            verification_token=verification_token,
        )
    elif otp_code:
        challenge, token = verify_otp_challenge(
            phone_number=normalized_phone,
            purpose=OTPPurpose.PIN_RESET,
            otp_code=otp_code,
            challenge_id=challenge_id,
            actor=actor,
        )
        consume_verification_token(
            phone_number=normalized_phone,
            purpose=OTPPurpose.PIN_RESET,
            verification_token=token,
        )
    else:
        raise ValidationError(_("Either verification_token or otp_code is required for PIN reset."))

    validate_pin_strength(new_pin)
    user.set_pin(new_pin)
    user.save(update_fields=["password", "updated_at"])

    revoke_all_user_sessions(user, reason="pin_reset_otp")
    log_pin_reset(user, actor=actor)
    return user


def check_can_manage_memberships(actor: Any, institution: Institution) -> None:
    """Verify actor has authority to approve/reject memberships in this institution."""
    if not actor or not getattr(actor, "is_authenticated", False):
        raise PermissionDenied(_("Authentication required to manage institution memberships."))

    if getattr(actor, "is_superuser", False):
        return

    # Check actor's active administrative membership in this institution
    has_perm = InstitutionMembership.all_objects.filter(
        user=actor,
        institution_id=institution.id,
        role__in=[
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
            UserRole.AUTHORIZED_STAFF,
        ],
        status=MembershipStatus.ACTIVE,
    ).exists()

    if not has_perm:
        raise PermissionDenied(
            _(
                "You do not have administrative authority to manage memberships for this institution."
            )
        )


@transaction.atomic
def approve_institution_membership(
    membership_id: int,
    actor: Any,
    student_data: dict[str, Any] | None = None,
) -> InstitutionMembership:
    """Approve a pending institution membership (DEC-07).

    Approval also provisions the role profile:
    - TEACHER gets a TeacherProfile so the head can assign subjects immediately.
    - STUDENT optionally gets a StudentProfile + enrollment when the approver
      supplies the class/year/guardian details collected in the approval form.
    """
    try:
        membership = InstitutionMembership.all_objects.select_related("institution", "user").get(
            id=membership_id
        )
    except InstitutionMembership.DoesNotExist:
        raise ValidationError(_("Institution membership not found.")) from None

    check_can_manage_memberships(actor, membership.institution)

    if membership.status != MembershipStatus.PENDING:
        raise ValidationError(
            _(f"Membership is not pending approval (current status: {membership.status}).")
        )

    membership.status = MembershipStatus.ACTIVE
    membership.save(update_fields=["status", "updated_at"])

    # If user was PENDING, activate user as well (legacy registrations).
    if membership.user.status == UserStatus.PENDING:
        membership.user.status = UserStatus.ACTIVE
        membership.user.is_active = True
        membership.user.save(update_fields=["status", "is_active", "updated_at"])

    if membership.role == UserRole.TEACHER:
        from apps.teachers.models import TeacherProfile

        TeacherProfile.objects.get_or_create(
            institution=membership.institution,
            membership=membership,
            defaults={
                "name_bn": membership.user.name or membership.user.phone_number,
                "name_en": membership.user.name or membership.user.phone_number,
                "designation": "Teacher",
            },
        )

    if membership.role == UserRole.STUDENT and student_data:
        from apps.students.services import StudentService

        actor_membership = InstitutionMembership.all_objects.filter(
            user=actor,
            institution=membership.institution,
            status=MembershipStatus.ACTIVE,
        ).first()
        StudentService.create_student(
            institution=membership.institution,
            student_id=student_data["student_id"],
            name_bn=membership.user.name or membership.user.phone_number,
            name_en=membership.user.name or membership.user.phone_number,
            user=membership.user,
            class_grade_id=student_data.get("class_grade_id"),
            academic_year_id=student_data.get("academic_year_id"),
            roll_number=student_data.get("roll_number", ""),
            guardian_name=student_data.get("guardian_name", ""),
            guardian_phone=student_data.get("guardian_phone", ""),
            actor_user=actor,
            actor_membership=actor_membership,
        )

    log_membership_approved(membership, actor=actor)
    return membership


@transaction.atomic
def reject_institution_membership(
    membership_id: int,
    actor: Any,
    reason: str = "",
) -> InstitutionMembership:
    """Reject a pending institution membership (DEC-07)."""
    try:
        membership = InstitutionMembership.all_objects.select_related("institution", "user").get(
            id=membership_id
        )
    except InstitutionMembership.DoesNotExist:
        raise ValidationError(_("Institution membership not found.")) from None

    check_can_manage_memberships(actor, membership.institution)

    if membership.status != MembershipStatus.PENDING:
        raise ValidationError(
            _(f"Membership is not pending approval (current status: {membership.status}).")
        )

    membership.status = MembershipStatus.INACTIVE
    membership.save(update_fields=["status", "updated_at"])

    log_membership_rejected(membership, reason=reason, actor=actor)
    return membership


def revoke_all_user_sessions(user: User, reason: str = "security_event") -> int:
    """Revoke all active sessions for a user (AUTH-006, SEC-004, D08)."""
    count = AuthSession.objects.filter(user=user, revoked_at__isnull=True).update(
        revoked_at=timezone.now()
    )
    log_all_sessions_revoked(user, reason=reason)
    return count


def login_user(
    phone_number: str,
    pin: str,
    ip_address: str | None = None,
    user_agent: str = "",
) -> dict:
    """Authenticate user with phone number and PIN (AUTH-001, AUTH-005, SEC-001, SEC-006).

    Enforces 30-minute lockout after 5 consecutive failed PIN attempts.
    Returns short-lived access token, refresh token with rotation family, and membership context.
    """
    normalized_phone = normalize_phone_number(phone_number)

    # 1. Lockout check (SEC-006: 30 minutes after 5 failed attempts)
    lockout_key = build_tenant_cache_key("auth", f"lockout:{normalized_phone}", tenant_id=None)
    attempts_key = build_tenant_cache_key("auth", f"attempts:{normalized_phone}", tenant_id=None)

    if cache.get(lockout_key):
        raise AccountLockedError(
            _(
                "Account is temporarily locked due to repeated failed login attempts. Please try again in 30 minutes."
            )
        )

    # 2. Look up user account
    user = User.objects.filter(phone_number=normalized_phone).first()

    # 3. Verify credentials
    if not user or not user.check_pin(pin):
        max_attempts = getattr(settings, "AUTH_LOGIN_MAX_FAILED_ATTEMPTS", 5)
        lockout_duration = getattr(settings, "AUTH_LOGIN_LOCKOUT_SECONDS", 1800)

        attempts = cache.get(attempts_key, 0) + 1

        if attempts >= max_attempts:
            cache.set(lockout_key, True, timeout=lockout_duration)
            cache.delete(attempts_key)
            log_account_locked(normalized_phone, lockout_duration, ip_address=ip_address)
            raise AccountLockedError(
                _(
                    "Account is temporarily locked due to repeated failed login attempts. Please try again in 30 minutes."
                )
            )

        cache.set(attempts_key, attempts, timeout=lockout_duration)
        log_login_failed(
            normalized_phone,
            reason="invalid_credentials",
            ip_address=ip_address,
            attempts_remaining=max_attempts - attempts,
        )
        raise AuthenticationFailedError(_("Invalid phone number or PIN."))

    # 4. Check user status
    if user.status == UserStatus.PENDING:
        log_login_failed(normalized_phone, reason="account_pending", ip_address=ip_address)
        raise AccountPendingError(
            _("Your account registration is pending approval by an institution administrator.")
        )

    if user.status in (UserStatus.SUSPENDED, UserStatus.INACTIVE) or not user.is_active:
        log_login_failed(normalized_phone, reason="account_inactive", ip_address=ip_address)
        raise AccountInactiveError(_("This account is currently inactive or suspended."))

    # 5. Clear failed attempts on successful authentication
    cache.delete(attempts_key)
    cache.delete(lockout_key)

    # 6. Issue tokens & create session (AUTH-006, SEC-004, SEC-005)
    access_token = create_access_token(user)
    refresh_token, jti, family_id = create_refresh_token(user)

    refresh_lifetime = getattr(settings, "AUTH_REFRESH_TOKEN_LIFETIME", 604800)
    session = AuthSession.objects.create(
        user=user,
        jti=jti,
        token_hash=hash_token(refresh_token),
        family_id=family_id,
        ip_address=ip_address,
        user_agent=user_agent[:500] if user_agent else "",
        expires_at=timezone.now() + timedelta(seconds=refresh_lifetime),
    )

    log_login_success(user, ip_address=ip_address, user_agent=user_agent)

    # 7. Collect active memberships for multi-school context, plus pending
    # requests so the client can show a limited "awaiting approval" session.
    memberships = (
        InstitutionMembership.all_objects.filter(
            user=user,
            status=MembershipStatus.ACTIVE,
        )
        .select_related("institution")
        .order_by("-is_primary", "institution__name")
    )
    pending_memberships = (
        InstitutionMembership.all_objects.filter(
            user=user,
            status=MembershipStatus.PENDING,
        )
        .select_related("institution")
        .order_by("institution__name")
    )

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "Bearer",
        "expires_in": getattr(settings, "AUTH_ACCESS_TOKEN_LIFETIME", 86400),
        "user": user,
        "memberships": memberships,
        "pending_memberships": pending_memberships,
        "session_id": str(session.id),
    }


def refresh_token_session(
    refresh_token: str,
    ip_address: str | None = None,
    user_agent: str = "",
) -> dict:
    """Rotate and refresh access token with replay attack defense (SEC-004, D08)."""
    try:
        payload = decode_token(refresh_token, expected_type="refresh")
    except TokenExpiredError as exc:
        raise TokenExpiredError(_("Refresh token has expired.")) from exc
    except InvalidTokenError as exc:
        raise InvalidTokenError(_("Invalid refresh token.")) from exc

    jti = payload.get("jti")

    session = AuthSession.objects.filter(jti=jti).select_related("user").first()
    if not session:
        raise InvalidTokenError(_("Session not found for refresh token."))

    # Replay attack defense: If rotated or revoked, revoke all sessions in the family
    if session.revoked_at is not None or session.rotated_at is not None:
        AuthSession.objects.filter(family_id=session.family_id, revoked_at__isnull=True).update(
            revoked_at=timezone.now()
        )
        log_replay_attack_detected(session.user, jti=jti, ip_address=ip_address)
        raise TokenReplayError(
            _(
                "Refresh token replay detected. All active sessions in this family have been revoked."
            )
        )

    # Expiry verification
    if session.expires_at <= timezone.now():
        raise TokenExpiredError(_("Refresh token has expired."))

    # Verify user eligibility
    user = session.user
    if not user.is_active or user.status != UserStatus.ACTIVE:
        raise AccountInactiveError(_("User account is inactive or suspended."))

    # Mark current session rotated
    session.rotated_at = timezone.now()
    session.save(update_fields=["rotated_at"])

    # Issue new token pair within the same rotation family
    new_access = create_access_token(user)
    new_refresh, new_jti, _family_id = create_refresh_token(user, family_id=session.family_id)
    refresh_lifetime = getattr(settings, "AUTH_REFRESH_TOKEN_LIFETIME", 604800)

    AuthSession.objects.create(
        user=user,
        jti=new_jti,
        token_hash=hash_token(new_refresh),
        family_id=session.family_id,
        ip_address=ip_address or session.ip_address,
        user_agent=user_agent or session.user_agent,
        expires_at=timezone.now() + timedelta(seconds=refresh_lifetime),
    )

    log_token_refreshed(user, jti=new_jti)

    return {
        "access_token": new_access,
        "refresh_token": new_refresh,
        "token_type": "Bearer",
        "expires_in": getattr(settings, "AUTH_ACCESS_TOKEN_LIFETIME", 86400),
    }


def logout_session(
    refresh_token: str | None = None,
    user: User | None = None,
    all_devices: bool = False,
) -> None:
    """Revoke session credentials upon user logout (SEC-004, D08)."""
    if all_devices and user:
        revoke_all_user_sessions(user, reason="logout_all_devices")
        return

    if refresh_token:
        try:
            payload = decode_token(refresh_token, expected_type="refresh", verify_expiration=False)
            jti = payload.get("jti")
            session = AuthSession.objects.filter(jti=jti, revoked_at__isnull=True).first()
            if session:
                session.revoke()
                log_token_revoked(session.user, jti=jti, reason="logout")
                return
        except InvalidTokenError:
            pass

    if user:
        recent = (
            AuthSession.objects.filter(user=user, revoked_at__isnull=True)
            .order_by("-created_at")
            .first()
        )
        if recent:
            recent.revoke()
            log_token_revoked(user, jti=recent.jti, reason="logout")


# =============================================================================
# Guardian Contacts, Relationships, and Recipient Resolution (M3.6, OCE-68)
# =============================================================================


@dataclass
class GuardianRecipient:
    """Recipient data contract for notification delivery (PRD 5.4, 6.2)."""

    student_id: int
    student_name: str
    guardian_id: str
    guardian_name: str
    phone_number: str
    relationship: str
    relationship_label: str
    is_primary: bool
    can_receive_sms: bool


@transaction.atomic
def create_guardian(
    institution: Institution,
    name: str,
    phone_number: str,
    relationship_label: str = "",
    email: str = "",
    notes: str = "",
    is_active: bool = True,
    actor: Any | None = None,
) -> Guardian:
    """Create a new guardian contact record scoped to an institution (M3.6, OCE-68).

    Invariants:
    - Guardians are contact records, NOT authenticated user accounts (BR-005, AUTHZ-009).
    - Phone numbers are non-unique to accommodate shared household devices.
    """
    with tenant_context(institution.id):
        normalized_phone = normalize_phone_number(phone_number)
        guardian = Guardian(
            institution=institution,
            name=name.strip(),
            phone_number=normalized_phone,
            relationship_label=relationship_label.strip(),
            email=email.strip(),
            notes=notes.strip(),
            is_active=is_active,
        )
        guardian.full_clean()
        guardian.save()

        log_guardian_created(guardian, actor=actor)
        return guardian


@transaction.atomic
def update_guardian(guardian: Guardian, actor: Any | None = None, **fields: Any) -> Guardian:
    """Update fields on a guardian contact record (M3.6, OCE-68)."""
    with tenant_context(guardian.institution_id):
        allowed_fields = {
            "name",
            "phone_number",
            "relationship_label",
            "email",
            "notes",
            "is_active",
        }
        updated_keys = []

        for key, val in fields.items():
            if key in allowed_fields:
                if key == "phone_number" and val:
                    val = normalize_phone_number(val)
                elif isinstance(val, str):
                    val = val.strip()
                setattr(guardian, key, val)
                updated_keys.append(key)

        guardian.full_clean()
        guardian.save()

        log_guardian_updated(guardian, actor=actor, updated_fields=updated_keys)
        return guardian


@transaction.atomic
def delete_guardian(guardian: Guardian, actor: Any | None = None) -> None:
    """Delete a guardian contact record and cascade unlinks (M3.6, OCE-68)."""
    with tenant_context(guardian.institution_id):
        log_guardian_deleted(guardian, actor=actor)
        guardian.delete()


@transaction.atomic
def link_student_guardian(
    institution: Institution,
    student: User | int,
    guardian: Guardian | Any,
    relationship: str = GuardianRelationship.LEGAL_GUARDIAN,
    relationship_label: str = "",
    is_primary: bool = False,
    can_receive_sms: bool = True,
    actor: Any | None = None,
) -> StudentGuardian:
    """Link a student to a guardian contact within an institution (M3.6, OCE-68).

    Rules:
    - Sibling support: multiple students can link to the same guardian contact.
    - Multiple guardians: a student can have multiple contacts (e.g. father, mother).
    - Primary designation: If is_primary=True, other guardians for this student are demoted.
    - Cross-tenant validation: both student and guardian must belong to institution.
    """
    inst_id = institution.id if isinstance(institution, Institution) else int(institution)
    with tenant_context(inst_id):
        student_id = student.id if isinstance(student, User) else int(student)
        guardian_id = guardian.id if isinstance(guardian, Guardian) else guardian

        # Demote existing primary contacts if setting a new primary
        if is_primary:
            StudentGuardian.all_objects.filter(
                institution_id=inst_id,
                student_id=student_id,
                is_primary=True,
            ).update(is_primary=False)

        student_guardian, created = StudentGuardian.all_objects.update_or_create(
            institution_id=inst_id,
            student_id=student_id,
            guardian_id=guardian_id,
            defaults={
                "relationship": relationship,
                "relationship_label": relationship_label.strip(),
                "is_primary": is_primary,
                "can_receive_sms": can_receive_sms,
            },
        )
        student_guardian.full_clean()
        student_guardian.save()

        log_student_guardian_linked(student_guardian, actor=actor)
        return student_guardian


@transaction.atomic
def update_student_guardian_link(
    student_guardian: StudentGuardian,
    actor: Any | None = None,
    **fields: Any,
) -> StudentGuardian:
    """Update relationship properties or primary/SMS flags on a student-guardian link."""
    with tenant_context(student_guardian.institution_id):
        allowed_fields = {"relationship", "relationship_label", "is_primary", "can_receive_sms"}
        is_primary = fields.get("is_primary")

        if is_primary is True:
            StudentGuardian.all_objects.filter(
                institution_id=student_guardian.institution_id,
                student_id=student_guardian.student_id,
                is_primary=True,
            ).exclude(id=student_guardian.id).update(is_primary=False)

        for key, val in fields.items():
            if key in allowed_fields:
                if isinstance(val, str):
                    val = val.strip()
                setattr(student_guardian, key, val)

        student_guardian.full_clean()
        student_guardian.save()

        log_student_guardian_linked(student_guardian, actor=actor)
        return student_guardian


@transaction.atomic
def unlink_student_guardian(
    institution: Institution,
    student: User | int,
    guardian: Guardian | Any,
    actor: Any | None = None,
) -> None:
    """Unlink a student from a guardian contact within an institution."""
    inst_id = institution.id if isinstance(institution, Institution) else int(institution)
    with tenant_context(inst_id):
        student_id = student.id if isinstance(student, User) else int(student)
        guardian_id = guardian.id if isinstance(guardian, Guardian) else guardian

        link = StudentGuardian.all_objects.filter(
            institution_id=inst_id,
            student_id=student_id,
            guardian_id=guardian_id,
        ).first()

        if link:
            log_student_guardian_unlinked(link, actor=actor)
            link.delete()


def resolve_guardian_recipients(
    institution_id: int,
    student_id: int,
    only_sms_eligible: bool = True,
    primary_only: bool = False,
) -> list[GuardianRecipient]:
    """Resolve notification recipients for a given student in an institution.

    Features:
    - Filters to active guardian contacts only.
    - Honors SMS eligibility flag (`can_receive_sms`).
    - If `primary_only=True`, prioritizes primary contact or falls back to first eligible contact.
    """
    with tenant_context(institution_id):
        qs = StudentGuardian.all_objects.filter(
            institution_id=institution_id,
            student_id=student_id,
            guardian__is_active=True,
        ).select_related("student", "guardian")

        if only_sms_eligible:
            qs = qs.filter(can_receive_sms=True)

        links = list(qs)
        if not links:
            return []

        if primary_only:
            primaries = [link for link in links if link.is_primary]
            if primaries:
                links = primaries
            else:
                # Fallback to first contact to prevent lost critical alerts
                links = [links[0]]

        return [
            GuardianRecipient(
                student_id=link.student_id,
                student_name=link.student.name,
                guardian_id=str(link.guardian.id),
                guardian_name=link.guardian.name,
                phone_number=link.guardian.phone_number,
                relationship=link.relationship,
                relationship_label=link.relationship_label or link.guardian.relationship_label,
                is_primary=link.is_primary,
                can_receive_sms=link.can_receive_sms,
            )
            for link in links
        ]


def resolve_students_for_guardian_phone(
    institution_id: int,
    phone_number: str,
) -> list[dict[str, Any]]:
    """Resolve all students linked to a guardian phone number in an institution (M3.6).

    Directly addresses Bangladesh reality of siblings and shared household phones:
    - Returns all students associated with that contact within the specified institution.
    - Never leaks data across institutions (strict tenant isolation).
    """
    with tenant_context(institution_id):
        normalized_phone = normalize_phone_number(phone_number)
        links = (
            StudentGuardian.all_objects.filter(
                institution_id=institution_id,
                guardian__phone_number=normalized_phone,
                guardian__is_active=True,
            )
            .select_related("student", "guardian")
            .order_by("student__name")
        )

        return [
            {
                "student_id": link.student_id,
                "student_name": link.student.name,
                "student_phone": link.student.phone_number,
                "guardian_id": str(link.guardian_id),
                "guardian_name": link.guardian.name,
                "guardian_phone": link.guardian.phone_number,
                "relationship": link.relationship,
                "relationship_label": link.relationship_label or link.guardian.relationship_label,
                "is_primary": link.is_primary,
                "can_receive_sms": link.can_receive_sms,
            }
            for link in links
        ]


def resolve_all_guardian_recipients_for_students(
    institution_id: int,
    student_ids: list[int],
    primary_only: bool = True,
    only_sms_eligible: bool = True,
) -> dict[int, list[GuardianRecipient]]:
    """Batch recipient resolution for bulk messaging operations (PRD 5.4, 6.2)."""
    with tenant_context(institution_id):
        qs = StudentGuardian.all_objects.filter(
            institution_id=institution_id,
            student_id__in=student_ids,
            guardian__is_active=True,
        ).select_related("student", "guardian")

        if only_sms_eligible:
            qs = qs.filter(can_receive_sms=True)

        grouped: dict[int, list[StudentGuardian]] = {}
        for link in qs:
            grouped.setdefault(link.student_id, []).append(link)

        result: dict[int, list[GuardianRecipient]] = {}
        for s_id in student_ids:
            links = grouped.get(s_id, [])
            if not links:
                result[s_id] = []
                continue

            if primary_only:
                primaries = [item for item in links if item.is_primary]
                selected = primaries if primaries else [links[0]]
            else:
                selected = links

            result[s_id] = [
                GuardianRecipient(
                    student_id=item.student_id,
                    student_name=item.student.name,
                    guardian_id=str(item.guardian.id),
                    guardian_name=item.guardian.name,
                    phone_number=item.guardian.phone_number,
                    relationship=item.relationship,
                    relationship_label=item.relationship_label or item.guardian.relationship_label,
                    is_primary=item.is_primary,
                    can_receive_sms=item.can_receive_sms,
                )
                for item in selected
            ]

        return result
