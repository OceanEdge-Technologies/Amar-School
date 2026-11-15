"""User accounts and institution memberships models (M3.2 / OCE-64)."""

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
    ACTIVE = "ACTIVE", _("Active")
    SUSPENDED = "SUSPENDED", _("Suspended")
    INACTIVE = "INACTIVE", _("Inactive")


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

        if not pin:
            raise ValueError(_("Superusers must be created with a PIN."))

        return self.create_user(phone_number=phone_number, pin=pin, name=name, **extra_fields)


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
