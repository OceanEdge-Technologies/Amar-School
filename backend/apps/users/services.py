"""Service layer for user identity, credentials, and membership lifecycle (OCE-64)."""

from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.translation import gettext_lazy as _

from apps.institutions.context import tenant_context
from apps.institutions.models import Institution

from .events import (
    log_account_status_changed,
    log_membership_created,
    log_membership_status_changed,
    log_pin_changed,
    log_pin_reset,
    log_user_registered,
)
from .models import InstitutionMembership, MembershipStatus, User, UserRole, UserStatus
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

    log_pin_changed(user, actor=actor)


@transaction.atomic
def reset_pin(user: User, new_pin: str, actor: Any | None = None) -> None:
    """Administrative or OTP-verified PIN reset (AUTH-003, AUTH-004)."""
    validate_pin_strength(new_pin)
    user.set_pin(new_pin)
    user.save(update_fields=["password", "updated_at"])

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
