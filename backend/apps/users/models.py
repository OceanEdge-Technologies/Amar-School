"""User accounts, memberships, and OTP challenge models (M3.2/M3.3, OCE-64, OCE-65)."""

import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel

from .validators import normalize_phone_number, validate_pin_strength


class UserStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending Approval")
    ACTIVE = "ACTIVE", _("Active")
    SUSPENDED = "SUSPENDED", _("Suspended")
    INACTIVE = "INACTIVE", _("Inactive")


class UserRole(models.TextChoices):
    STUDENT = "STUDENT", _("Student")
    TEACHER = "TEACHER", _("Teacher")
    HEAD_TEACHER = "HEAD_TEACHER", _("Head Teacher")
    COACHING_DIRECTOR = "COACHING_DIRECTOR", _("Coaching Director")
    AUTHORIZED_STAFF = "AUTHORIZED_STAFF", _("Authorized Staff")


class MembershipStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending Approval")
    ACTIVE = "ACTIVE", _("Active")
    SUSPENDED = "SUSPENDED", _("Suspended")
    INACTIVE = "INACTIVE", _("Inactive")


class OTPPurpose(models.TextChoices):
    REGISTRATION = "REGISTRATION", _("Registration")
    PIN_RESET = "PIN_RESET", _("PIN Reset")
    LOGIN = "LOGIN", _("Login")
    MEMBERSHIP_REQUEST = "MEMBERSHIP_REQUEST", _("Membership Request")


class OTPStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending")
    VERIFIED = "VERIFIED", _("Verified")
    EXPIRED = "EXPIRED", _("Expired")
    FAILED_MAX_ATTEMPTS = "FAILED_MAX_ATTEMPTS", _("Failed Max Attempts")
    INVALIDATED = "INVALIDATED", _("Invalidated")


class OTPDispatchState(models.TextChoices):
    """Provider-level state of the latest OTP SMS dispatch."""

    PENDING = "PENDING", _("Pending Dispatch")
    SUBMITTED = "SUBMITTED", _("Submitted to Provider")
    DELIVERED = "DELIVERED", _("Delivered")
    FAILED = "FAILED", _("Dispatch Failed")
    REJECTED = "REJECTED", _("Rejected by Provider")
    UNCONFIRMED = "UNCONFIRMED", _("Delivery Unconfirmed")


class UserManager(BaseUserManager):
    """Custom user manager supporting normalized phone numbers and PIN authentication."""

    def create_user(
        self, phone_number: str, pin: str | None = None, name: str = "", **extra_fields
    ):
        if not phone_number:
            raise ValueError(_("A valid phone number is required."))

        normalized_phone = normalize_phone_number(phone_number)
        extra_fields.setdefault("status", UserStatus.ACTIVE)
        extra_fields.setdefault("is_active", True)

        user = self.model(phone_number=normalized_phone, name=name, **extra_fields)
        if pin:
            user.set_pin(pin)
        else:
            user.set_unusable_password()

        user.save(using=self._db)
        return user

    def create_superuser(
        self, phone_number: str, pin: str | None = None, name: str = "Superuser", **extra_fields
    ):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("status", UserStatus.ACTIVE)
        extra_fields.setdefault("is_active", True)

        resolved_pin = pin if pin is not None else extra_fields.pop("password", None)
        if not resolved_pin:
            raise ValueError(_("Superusers must be created with a PIN."))

        return self.create_user(
            phone_number=phone_number, pin=resolved_pin, name=name, **extra_fields
        )


class User(AbstractBaseUser, PermissionsMixin):
    """Global user identity model for Amar School (AUTH-001 - AUTH-007).

    Authentication uses normalized phone number and cryptographically hashed PIN.
    Identity is strictly decoupled from academic domain profiles (M5).
    """

    id = models.BigAutoField(primary_key=True)
    phone_number = models.CharField(
        max_length=20,
        unique=True,
        db_index=True,
        help_text=_("Normalized Bangladeshi phone number in E.164 format (+8801XXXXXXXXX)."),
    )
    name = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(
        max_length=32,
        choices=UserStatus.choices,
        default=UserStatus.ACTIVE,
        db_index=True,
    )
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "phone_number"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        db_table = "users"
        ordering = ["-created_at"]

    def __str__(self):
        display_name = f"{self.name} " if self.name else ""
        return f"{display_name}({self.phone_number})"

    def set_pin(self, raw_pin: str) -> None:
        """Validate PIN strength and store as a cryptographically secure hash (AUTH-004)."""
        validate_pin_strength(raw_pin)
        self.set_password(raw_pin)

    def check_pin(self, raw_pin: str) -> bool:
        """Check provided PIN against the one-way cryptographic hash."""
        return self.check_password(raw_pin)


class InstitutionMembership(TenantScopedModel):
    """Associates a User with an Institution and an approved Role (PRD 3.1, 3.3, FR-004, TEN-004).

    Inherits TenantScopedModel:
    - Scoped strictly by institution_id (TEN-004, TEN-005).
    - Default manager 'objects' filters by active tenant context.
    - Explicit manager 'all_objects' for cross-tenant administration.
    """

    user = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="memberships",
        verbose_name=_("User"),
    )
    role = models.CharField(
        max_length=32,
        choices=UserRole.choices,
        db_index=True,
        verbose_name=_("Role"),
    )
    status = models.CharField(
        max_length=32,
        choices=MembershipStatus.choices,
        default=MembershipStatus.ACTIVE,
        db_index=True,
        verbose_name=_("Status"),
    )
    is_primary = models.BooleanField(
        default=False,
        help_text=_("Indicates the default primary institution for multi-school accounts."),
    )
    joined_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "institution_memberships"
        ordering = ["institution", "user"]
        unique_together = [["institution", "user", "role"]]
        indexes = [
            # Composite index starting with institution_id (TEN-007)
            models.Index(
                fields=["institution", "user", "role"],
                name="idx_memb_inst_user_role",
            ),
            models.Index(
                fields=["institution", "status"],
                name="idx_memb_inst_status",
            ),
        ]

    def __str__(self):
        return f"Membership(user={self.user.phone_number}, inst={self.institution_id}, role={self.role})"

    @property
    def is_active(self) -> bool:
        return self.status == MembershipStatus.ACTIVE


class OTPChallenge(models.Model):
    """Lifecycle model for one-time verification challenges (AUTH-002, AUTH-003, AUTH-005, DEC-07).

    Security invariants:
    - Plaintext OTP secret is NEVER stored or logged (AUTH-002, AUTH-004). Only cryptographic hash in `otp_hash`.
    - Bound to normalized phone number and explicit purpose.
    - Protected by expiry, one-time use, attempt throttling, and resend cooldown.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    phone_number = models.CharField(
        max_length=20,
        db_index=True,
        help_text=_("Normalized phone number in E.164 format (+8801XXXXXXXXX)."),
    )
    purpose = models.CharField(
        max_length=32,
        choices=OTPPurpose.choices,
        db_index=True,
        help_text=_("Purpose of the OTP challenge."),
    )
    otp_hash = models.CharField(
        max_length=255,
        help_text=_("Cryptographic one-way hash of the OTP secret. Plaintext is never stored."),
    )
    status = models.CharField(
        max_length=32,
        choices=OTPStatus.choices,
        default=OTPStatus.PENDING,
        db_index=True,
    )
    attempts = models.PositiveSmallIntegerField(
        default=0,
        help_text=_("Number of failed verification attempts."),
    )
    max_attempts = models.PositiveSmallIntegerField(
        default=5,
        help_text=_("Maximum verification attempts allowed before lockout."),
    )
    expires_at = models.DateTimeField(
        help_text=_("Timestamp when this challenge expires."),
    )
    resend_available_at = models.DateTimeField(
        help_text=_("Timestamp before which a new challenge cannot be requested."),
    )
    verified_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text=_("Timestamp when challenge was successfully verified."),
    )
    verification_token = models.CharField(
        max_length=64,
        blank=True,
        default="",
        db_index=True,
        help_text=_(
            "Single-use token issued upon successful verification to authorize subsequent registration/change."
        ),
    )
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="otp_challenges",
        help_text=_("Optional institution scope for tenant-linked challenges."),
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text=_("Contextual metadata associated with the challenge."),
    )
    otp_nonce = models.CharField(
        max_length=64,
        blank=True,
        default="",
        help_text=_(
            "Random nonce used to derive the OTP deterministically so the same "
            "code can be resent without storing plaintext."
        ),
    )
    send_count = models.PositiveSmallIntegerField(
        default=0,
        help_text=_("Number of SMS send attempts accepted by the provider for this challenge."),
    )
    last_sms_message = models.ForeignKey(
        "common.SMSMessage",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="otp_challenges",
        help_text=_("Latest SMS ledger entry dispatched for this OTP challenge."),
    )
    last_dispatch_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text=_("Timestamp of the latest provider dispatch attempt."),
    )
    dispatch_state = models.CharField(
        max_length=32,
        choices=OTPDispatchState.choices,
        default=OTPDispatchState.PENDING,
        db_index=True,
        help_text=_("Provider-level state of the latest OTP SMS dispatch."),
    )
    last_error_code = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text=_("Safe provider error code from the latest dispatch attempt."),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "otp_challenges"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["phone_number", "purpose", "status"],
                name="idx_otp_phone_purpose_status",
            ),
            models.Index(
                fields=["expires_at"],
                name="idx_otp_expires_at",
            ),
            models.Index(
                fields=["verification_token"],
                name="idx_otp_token",
            ),
        ]

    def __str__(self):
        return (
            f"OTPChallenge(phone={self.phone_number}, purpose={self.purpose}, status={self.status})"
        )

    def is_expired(self) -> bool:
        return timezone.now() > self.expires_at

    def is_pending(self) -> bool:
        return self.status == OTPStatus.PENDING and not self.is_expired()


class AuthSession(models.Model):
    """Authenticated session and refresh token lifecycle (AUTH-006, SEC-004, SEC-005, D08).

    Stores SHA-256 hash of refresh token secret to protect credentials at rest.
    Enforces Refresh Token Rotation (RTR), family-based replay attack mitigation,
    revocation, and multi-device sessions.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="auth_sessions",
        verbose_name=_("User"),
    )
    jti = models.CharField(
        max_length=64,
        unique=True,
        db_index=True,
        help_text=_("Unique identifier for the current refresh token."),
    )
    token_hash = models.CharField(
        max_length=128,
        db_index=True,
        help_text=_("SHA-256 hash of the refresh token secret."),
    )
    family_id = models.UUIDField(
        default=uuid.uuid4,
        db_index=True,
        help_text=_("Token family UUID for rotation and replay attack mitigation."),
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)
    rotated_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "auth_sessions"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "expires_at"], name="idx_auth_sess_user_exp"),
            models.Index(fields=["family_id"], name="idx_auth_sess_family"),
        ]

    def __str__(self):
        return f"AuthSession(user={self.user_id}, jti={self.jti[:8]}..., active={self.is_active})"

    @property
    def is_active(self) -> bool:
        return (
            self.revoked_at is None and self.rotated_at is None and self.expires_at > timezone.now()
        )

    def revoke(self) -> None:
        if self.revoked_at is None:
            self.revoked_at = timezone.now()
            self.save(update_fields=["revoked_at"])


class GuardianRelationship(models.TextChoices):
    """Recognized guardian relationship types (M3.6, OCE-68)."""

    FATHER = "FATHER", _("Father")
    MOTHER = "MOTHER", _("Mother")
    LEGAL_GUARDIAN = "LEGAL_GUARDIAN", _("Legal Guardian")
    UNCLE = "UNCLE", _("Uncle")
    AUNT = "AUNT", _("Aunt")
    GRANDPARENT = "GRANDPARENT", _("Grandparent")
    BROTHER = "BROTHER", _("Brother")
    SISTER = "SISTER", _("Sister")
    OTHER = "OTHER", _("Other")


class Guardian(TenantScopedModel):
    """Guardian contact record for student messaging and emergency contact (M3.6, OCE-68, D06 4.6).

    Invariants:
    - Guardians are contact records, NOT authenticated login users in Release One (AUTHZ-009, BR-005).
    - No PIN, password, or login credentials.
    - Phone number is validated in E.164 format (+8801XXXXXXXXX).
    - Phone numbers are NOT unique globally or per-institution:
      Multiple guardians or students may share a single phone number (shared household phone / siblings).
    - Scoped strictly by institution_id (TenantScopedModel).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200, db_index=True, verbose_name=_("Guardian Name"))
    phone_number = models.CharField(
        max_length=20,
        db_index=True,
        help_text=_("Normalized Bangladeshi phone number in E.164 format (+8801XXXXXXXXX)."),
        verbose_name=_("Phone Number"),
    )
    relationship_label = models.CharField(
        max_length=50,
        blank=True,
        default="",
        help_text=_("Descriptive relationship label (e.g., 'Father', 'Chacha')."),
        verbose_name=_("Relationship Label"),
    )
    email = models.EmailField(blank=True, default="", verbose_name=_("Email Address"))
    is_active = models.BooleanField(default=True, verbose_name=_("Is Active"))
    notes = models.TextField(blank=True, default="", verbose_name=_("Notes"))
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "guardians"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["institution", "phone_number"], name="idx_guard_inst_phone"),
            models.Index(fields=["institution", "name"], name="idx_guard_inst_name"),
            models.Index(fields=["institution", "is_active"], name="idx_guard_inst_active"),
        ]

    def __str__(self):
        return f"{self.name} ({self.phone_number})"

    def clean(self):
        super().clean()
        if self.phone_number:
            self.phone_number = normalize_phone_number(self.phone_number)


class StudentGuardian(TenantScopedModel):
    """M:N relationship linking a student to a guardian contact within an institution (D06 Section 4.6).

    Invariants:
    - Scoped strictly by institution_id (TenantScopedModel).
    - Both student and guardian must belong to the same institution.
    - A student may have multiple guardians (e.g. Father, Mother).
    - Multiple students (e.g. siblings) can link to the same guardian record.
    - Exactly one primary guardian per student is recommended for single-recipient SMS.
    - `can_receive_sms` controls SMS notification eligibility (PRD 5.4, 6.2).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="guardian_links",
        verbose_name=_("Student"),
    )
    guardian = models.ForeignKey(
        "users.Guardian",
        on_delete=models.CASCADE,
        related_name="student_links",
        verbose_name=_("Guardian"),
    )
    relationship = models.CharField(
        max_length=32,
        choices=GuardianRelationship.choices,
        default=GuardianRelationship.LEGAL_GUARDIAN,
        verbose_name=_("Relationship Type"),
    )
    relationship_label = models.CharField(
        max_length=50,
        blank=True,
        default="",
        verbose_name=_("Specific Relationship Label"),
    )
    is_primary = models.BooleanField(
        default=False,
        help_text=_("Indicates whether this guardian is the primary contact for notifications."),
        verbose_name=_("Is Primary Contact"),
    )
    can_receive_sms = models.BooleanField(
        default=True,
        help_text=_(
            "Indicates whether this guardian contact is eligible to receive SMS notifications."
        ),
        verbose_name=_("Can Receive SMS"),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "student_guardians"
        ordering = ["-is_primary", "created_at"]
        unique_together = [["institution", "student", "guardian"]]
        indexes = [
            models.Index(fields=["institution", "student"], name="idx_stguard_inst_student"),
            models.Index(fields=["institution", "guardian"], name="idx_stguard_inst_guardian"),
            models.Index(
                fields=["institution", "student", "is_primary"],
                name="idx_stguard_inst_st_primary",
            ),
            models.Index(
                fields=["institution", "can_receive_sms"],
                name="idx_stguard_inst_sms",
            ),
        ]

    def __str__(self):
        return f"StudentGuardian(student={self.student_id}, guardian={self.guardian.name}, primary={self.is_primary})"

    def clean(self):
        super().clean()
        from django.core.exceptions import ValidationError

        if self.guardian_id and self.institution_id:
            guardian = getattr(self, "guardian", None)
            if guardian is None:
                from apps.users.models import Guardian

                guardian = Guardian.all_objects.filter(id=self.guardian_id).first()

            if guardian and guardian.institution_id != self.institution_id:
                raise ValidationError(
                    _("Guardian must belong to the same institution as the student.")
                )
        if self.student_id and self.institution_id:
            from apps.users.models import InstitutionMembership

            if not InstitutionMembership.all_objects.filter(
                institution_id=self.institution_id, user_id=self.student_id
            ).exists():
                raise ValidationError(_("Student must have a membership in this institution."))
