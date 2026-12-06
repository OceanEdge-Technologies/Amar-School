"""Institution tenant models and tenant-scoped base abstractions (TEN-001 - TEN-009)."""

from django.db import models
from django.utils.translation import gettext_lazy as _

from .context import get_current_tenant_id
from .exceptions import CrossTenantAccessError, CrossTenantWriteError, TenantRequiredError


class InstitutionType(models.TextChoices):
    SCHOOL = "SCHOOL", _("School")
    COACHING_CENTER = "COACHING_CENTER", _("Coaching Center")


class InstitutionStatus(models.TextChoices):
    ACTIVE = "ACTIVE", _("Active")
    SUSPENDED = "SUSPENDED", _("Suspended")
    PENDING = "PENDING", _("Pending Approval")


class Institution(models.Model):
    """Tenant model representing Schools and Solo Coaching Centers (PRD TEN-002, TEN-003)."""

    id = models.BigAutoField(primary_key=True)
    name = models.CharField(max_length=255, db_index=True)
    code = models.SlugField(
        max_length=50,
        unique=True,
        db_index=True,
        help_text=_("Unique identifier/slug for the institution (e.g. 'dhs-01')."),
    )
    institution_type = models.CharField(
        max_length=32,
        choices=InstitutionType.choices,
        default=InstitutionType.SCHOOL,
        db_index=True,
    )
    status = models.CharField(
        max_length=32,
        choices=InstitutionStatus.choices,
        default=InstitutionStatus.ACTIVE,
        db_index=True,
    )
    contact_phone = models.CharField(max_length=20, blank=True, default="")
    contact_email = models.EmailField(blank=True, default="")
    address = models.TextField(blank=True, default="")
    eiin_or_reg_no = models.CharField(
        max_length=64,
        blank=True,
        default="",
        verbose_name=_("EIIN or Registration No"),
    )
    logo = models.FileField(
        upload_to="institution_logos/",
        null=True,
        blank=True,
        verbose_name=_("Institution Logo"),
    )
    settings = models.JSONField(
        default=dict,
        blank=True,
        help_text=_("Institution-level configuration (e.g. attendance periods, calendar)."),
    )
    created_by = models.ForeignKey(
        "users.User",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_institutions",
        help_text=_("User who created this institution through self-service onboarding."),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "institutions"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["institution_type", "status"], name="idx_inst_type_status"),
        ]

    def __str__(self):
        return f"{self.name} ({self.code}) - {self.get_institution_type_display()}"


class TenantQuerySet(models.QuerySet):
    """QuerySet that enforces tenant scoping by default and provides explicit bypass."""

    def for_tenant(self, institution_id: int):
        """Explicitly scope this query to a specific institution."""
        return self.filter(institution_id=institution_id)

    def unscoped(self):
        """Explicitly opt out of automatic tenant filtering for system/admin operations."""
        return self.model.all_objects.all()


class TenantManager(models.Manager.from_queryset(TenantQuerySet)):
    """Default model manager for tenant-scoped models (PRD TEN-005, TEN-006).

    Filters queries by `get_current_tenant_id()` automatically.
    Returns `.none()` if no tenant context is active to prevent cross-tenant leaks,
    unless `.unscoped()` or the model's `all_objects` manager is used.
    """

    def get_queryset(self):
        qs = super().get_queryset()
        tenant_id = get_current_tenant_id()
        if tenant_id is not None:
            return qs.filter(institution_id=tenant_id)

        # Deny-by-default: If no tenant context is set, return empty queryset
        return qs.none()

    def unscoped(self):
        """Return an unscoped queryset across all institutions."""
        return self.model.all_objects.all()


class TenantScopedModel(models.Model):
    """Abstract base model for all tenant-owned entities (PRD TEN-004, TEN-005, TEN-006, TEN-007).

    Guarantees:
    - Every tenant-owned table contains `institution_id` (ForeignKey to institutions).
    - Default manager `objects` scopes to active tenant.
    - Explicit manager `all_objects` available for cross-tenant admin operations.
    - Automatic assignment of `institution_id` on save.
    - Server-side validation preventing cross-tenant writes or updates.
    """

    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        db_column="institution_id",
        related_name="%(app_label)s_%(class)s_records",
        verbose_name=_("Institution"),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantManager()
    all_objects = models.Manager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        current_id = get_current_tenant_id()

        # If institution_id is not set, auto-assign from context
        if not getattr(self, "institution_id", None):
            if current_id is not None:
                self.institution_id = current_id
            else:
                raise TenantRequiredError(
                    f"Cannot save {self.__class__.__name__} without an institution_id or active tenant context."
                )
        elif current_id is not None and self.institution_id != current_id:
            # Prevent writing/updating another tenant's record while scoped to current tenant
            raise CrossTenantWriteError(
                f"Cannot save {self.__class__.__name__} for institution {self.institution_id} "
                f"while scoped to tenant {current_id}."
            )

        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        current_id = get_current_tenant_id()
        if current_id is not None and self.institution_id != current_id:
            raise CrossTenantAccessError(
                f"Cannot delete {self.__class__.__name__} for institution {self.institution_id} "
                f"while scoped to tenant {current_id}."
            )
        super().delete(*args, **kwargs)
