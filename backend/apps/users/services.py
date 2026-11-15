"""Service layer for user identity, credentials, OTP verification, authentication, and membership lifecycle (OCE-64, OCE-65, OCE-66)."""

import secrets
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.cache import cache
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.common.notifications import get_sms_provider
from apps.institutions.cache import build_tenant_cache_key
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution

from .events import (
    log_account_locked,
    log_account_status_changed,
    log_all_sessions_revoked,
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
    InstitutionMembership,
    MembershipStatus,
    OTPChallenge,
    OTPPurpose,
    OTPStatus,
    User,
    UserRole,
    UserStatus,
)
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

    old_status = membership.status
    if old_status == new_status:
        return membership

    membership.status = new_status
    membership.save(update_fields=["status", "updated_at"])

    log_membership_status_changed(
        membership, old_status=old_status, new_status=new_status, actor=actor
    )
    return membership


def create_otp_challenge(
    phone_number: str,
    purpose: str,
    institution: Institution | None = None,
    metadata: dict | None = None,
    actor: Any | None = None,
) -> tuple[OTPChallenge, str]:
    """Create a new rate-limited OTP challenge and dispatch SMS via provider-neutral contract.

    Returns:
        tuple[OTPChallenge, str]: (challenge_instance, raw_otp_code)
        The raw_otp_code is returned strictly for caller dispatch/tests; it is NEVER persisted
        in plaintext or written to logs (AUTH-002, AUTH-004).
    """
    normalized_phone = normalize_phone_number(phone_number)

    if purpose not in OTPPurpose.values:
        raise ValidationError(_(f"Invalid OTP purpose: {purpose}"))

    now = timezone.now()

    # 1. Enforce resend cooldown (e.g. 60 seconds)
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

    # 2. Invalidate any prior pending challenges for this phone and purpose
    OTPChallenge.objects.filter(
        phone_number=normalized_phone,
        purpose=purpose,
        status=OTPStatus.PENDING,
    ).update(status=OTPStatus.INVALIDATED)

    # 3. Generate 6-digit numeric OTP and cryptographic hash (zero plaintext persistence)
    code = f"{secrets.randbelow(1_000_000):06d}"
    otp_hash = make_password(code)

    expiry_seconds = getattr(settings, "OTP_EXPIRY_SECONDS", 300)
    cooldown_seconds = getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60)
    max_attempts = getattr(settings, "OTP_MAX_ATTEMPTS", 5)

    challenge = OTPChallenge.objects.create(
        phone_number=normalized_phone,
        purpose=purpose,
        otp_hash=otp_hash,
        status=OTPStatus.PENDING,
        attempts=0,
        max_attempts=max_attempts,
        expires_at=now + timedelta(seconds=expiry_seconds),
        resend_available_at=now + timedelta(seconds=cooldown_seconds),
        institution=institution,
        metadata=metadata or {},
    )

    # 4. Dispatch SMS via provider-neutral notification contract (M4)
    sms_provider = get_sms_provider()
    message_text = (
        f"Amar School verification code: {code}. Valid for 5 minutes. Do not share this code."
    )

    inst_id = institution.id if institution else None
    try:
        delivery_result = sms_provider.send_sms(
            recipient=normalized_phone,
            message_text=message_text,
            institution_id=inst_id,
        )
        if not delivery_result.success:
            challenge.status = OTPStatus.INVALIDATED
            challenge.save(update_fields=["status", "updated_at"])
            raise ValidationError(_("Failed to deliver SMS verification code. Please try again."))
    except Exception as exc:
        challenge.status = OTPStatus.INVALIDATED
        challenge.save(update_fields=["status", "updated_at"])
        if isinstance(exc, ValidationError):
            raise
        raise ValidationError(
            _("Failed to deliver SMS verification code. Please try again.")
        ) from exc

    log_otp_requested(challenge, actor=actor)
    return challenge, code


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
) -> tuple[User, InstitutionMembership | None]:
    """Register a new user after verifying OTP (AUTH-002, DEC-07).

    If institution_id is supplied, establishes a pending membership requiring
    institution administrator approval before activation (DEC-07).
    """
    normalized_phone = normalize_phone_number(phone_number)

    # 1. Verify credentials and consume OTP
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
        raise ValidationError(_("An account with this phone number already exists."))

    # 3. Create user account
    user_status = UserStatus.PENDING if institution_id else UserStatus.ACTIVE
    user = User(
        phone_number=normalized_phone,
        name=name.strip(),
        status=user_status,
        is_active=(user_status == UserStatus.ACTIVE),
    )
    user.set_pin(pin)
    user.save()
    log_user_registered(user, actor=actor)

    membership = None
    if institution_id:
        try:
            institution = Institution.objects.get(id=institution_id)
        except Institution.DoesNotExist:
            raise ValidationError(
                _(f"Institution with ID {institution_id} does not exist.")
            ) from None

        membership = add_institution_membership(
            user=user,
            institution=institution,
            role=role,
            status=MembershipStatus.PENDING,
            is_primary=True,
            actor=actor,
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
) -> InstitutionMembership:
    """Approve a pending institution membership (DEC-07)."""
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

    # If user was PENDING, activate user as well
    if membership.user.status == UserStatus.PENDING:
        membership.user.status = UserStatus.ACTIVE
        membership.user.is_active = True
        membership.user.save(update_fields=["status", "is_active", "updated_at"])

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

    # 7. Collect active memberships for multi-school context
    memberships = (
        InstitutionMembership.all_objects.filter(
            user=user,
            status=MembershipStatus.ACTIVE,
        )
        .select_related("institution")
        .order_by("-is_primary", "institution__name")
    )

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "Bearer",
        "expires_in": getattr(settings, "AUTH_ACCESS_TOKEN_LIFETIME", 900),
        "user": user,
        "memberships": memberships,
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
        "expires_in": getattr(settings, "AUTH_ACCESS_TOKEN_LIFETIME", 900),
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
