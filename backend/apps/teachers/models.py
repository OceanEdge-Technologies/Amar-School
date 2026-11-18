"""Data models for Teacher Profiles and Teacher-Subject Assignments (OCE-39 / M5.3).

Derived from:
- D06 Database Design Section 4.4 (subjects) and 4.5 (teacher_profiles)
- D04 Roles and Permissions Matrix
- D49, D51, D53 (owner-approved OCE-39 decisions)
- D48 (student profile pattern: identity stays in M3, domain fields on the profile)
"""

from __future__ import annotations

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel
from apps.users.models import UserRole


class TeacherProfile(TenantScopedModel):
    """Institution-specific teacher profile linked to one M3 membership.

    Invariants:
    - Strictly scoped to a tenant via TenantScopedModel (institution_id).
    - One profile per membership per institution: unique(institution, membership).
    - The membership must belong to the same institution and hold the TEACHER or
      HEAD_TEACHER role (D49).
    - Phone, join date and active/inactive status remain authoritative on User and
      InstitutionMembership; they are never duplicated here.
    - ``employee_code`` is unique per institution only when non-blank.
    - No destructive delete is exposed; deactivation is a membership transition.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.CASCADE,
        related_name="teacher_profiles",
        verbose_name=_("Institution Membership"),
        help_text=_("Membership enforcing the TEACHER or HEAD_TEACHER role."),
    )
    name_bn = models.CharField(
        max_length=255,
        verbose_name=_("Name (Bangla)"),
        help_text=_("Full name in Bengali script."),
    )
    name_en = models.CharField(
        max_length=255,
        verbose_name=_("Name (English)"),
        help_text=_("Full name in English script."),
    )
    employee_code = models.CharField(
        max_length=50,
        blank=True,
        default="",
        db_index=True,
        verbose_name=_("Employee Code"),
        help_text=_("Optional institution-scoped employee identifier."),
    )
    designation = models.CharField(
        max_length=100,
        blank=True,
        default="",
        verbose_name=_("Designation"),
        help_text=_(
            "Display designation, e.g. 'Assistant Head Teacher'. Never used for authorization."
        ),
    )

    class Meta:
        db_table = "teacher_profiles"
        ordering = ["name_en", "name_bn"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "membership"],
                name="unique_institution_teacher_membership",
            ),
            models.UniqueConstraint(
                fields=["institution", "employee_code"],
                condition=~models.Q(employee_code=""),
                name="unique_institution_teacher_employee_code",
            ),
        ]
        indexes = [
            models.Index(fields=["institution", "employee_code"], name="idx_teacher_inst_emp"),
            models.Index(fields=["institution", "name_en"], name="idx_teacher_inst_name_en"),
        ]

    def __str__(self) -> str:
        return f"{self.display_name} ({self.employee_code or 'no-code'})"

    @property
    def user(self):
        """Global identity account reached through the membership (no duplication)."""
        return self.membership.user if self.membership_id else None

    @property
    def role(self) -> str:
        return self.membership.role if self.membership_id else ""

    @property
    def status(self) -> str:
        return self.membership.status if self.membership_id else ""

    @property
    def display_name(self) -> str:
        if self.name_bn and self.name_en:
            return f"{self.name_bn} ({self.name_en})"
        return self.name_bn or self.name_en or (self.user.name if self.user else "")

    @property
    def subjects(self):
        """Active subject assignments for this teacher within the institution."""
        return TeacherSubjectAssignment.all_objects.filter(
            institution_id=self.institution_id,
            teacher_membership_id=self.membership_id,
            is_active=True,
        ).select_related("subject")

    def clean(self) -> None:
        super().clean()
        if not self.membership_id:
            return
        if self.membership.institution_id != self.institution_id:
            raise ValidationError(
                {"membership": _("Membership belongs to a different institution.")}
            )
        if self.membership.role not in (UserRole.TEACHER, UserRole.HEAD_TEACHER):
            raise ValidationError(
                {
                    "membership": _(
                        "TeacherProfile membership must have the TEACHER or HEAD_TEACHER role."
                    )
                }
            )


class TeacherSubjectAssignment(TenantScopedModel):
    """Institution-scoped teacher subject specialisation (OCE-39 / D53).

    Invariants:
    - Membership and subject must belong to the same institution as the assignment.
    - Unique per (institution, teacher_membership, subject).
    - Unassignment is soft (``is_active=False``); rows are retained and reactivated.
    - Keyed on the membership, matching D06 5.2 ``teacher_membership_id`` for the
      future timetable module (OCE-57).
    - No academic-year dimension in Release One (DB-OQ-004 remains open).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    teacher_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.CASCADE,
        related_name="subject_assignments",
        verbose_name=_("Teacher Membership"),
    )
    subject = models.ForeignKey(
        "academic.Subject",
        on_delete=models.CASCADE,
        related_name="teacher_assignments",
        verbose_name=_("Subject"),
    )
    is_active = models.BooleanField(
        default=True,
        db_index=True,
        verbose_name=_("Is Active"),
    )
    deactivated_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name=_("Deactivated At"),
    )

    class Meta:
        db_table = "teacher_subject_assignments"
        ordering = ["subject__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "teacher_membership", "subject"],
                name="unique_institution_teacher_subject",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "teacher_membership", "is_active"],
                name="idx_tsa_inst_teacher_active",
            ),
            models.Index(fields=["institution", "subject"], name="idx_tsa_inst_subject"),
        ]

    def __str__(self) -> str:
        return f"{self.teacher_membership_id} -> {self.subject_id}"

    def clean(self) -> None:
        super().clean()
        if (
            self.teacher_membership_id
            and self.teacher_membership.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"teacher_membership": _("Teacher membership belongs to a different institution.")}
            )
        if self.teacher_membership_id and self.teacher_membership.role not in (
            UserRole.TEACHER,
            UserRole.HEAD_TEACHER,
        ):
            raise ValidationError(
                {
                    "teacher_membership": _(
                        "Assignments require a TEACHER or HEAD_TEACHER membership."
                    )
                }
            )
        if self.subject_id and self.subject.institution_id != self.institution_id:
            raise ValidationError({"subject": _("Subject belongs to a different institution.")})
