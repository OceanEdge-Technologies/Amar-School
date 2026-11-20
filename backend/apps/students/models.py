"""Data models for Student Profiles and Enrollment Management (OCE-38 / M5.2).

Derived from:
- D06 Database Design Section 4.5 (student_profiles)
- D05 Business Rules Section 4 (Student domain invariants)
- D04 Roles and Permissions Matrix (Student scope & authorization)
- DEC-05 (Academic structure, enrollment history preservation)
- PRD Addendum v1.1
"""

from __future__ import annotations

import datetime
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel
from apps.users.models import UserRole

from .constants import BloodGroup, Gender, StudentStatus


class StudentProfile(TenantScopedModel):
    """Institution-specific student academic profile.

    Invariants:
    - Strictly scoped to a tenant via TenantScopedModel (`institution_id`).
    - Decoupled from global User authentication identity; links to User and InstitutionMembership.
    - `(institution_id, student_id)` is unique per institution.
    - `(institution_id, user_id)` is unique per institution (one profile per student per school).
    - Preserves enrollment history: archiving a profile never cascades or overwrites historical records.
    - Tenant isolation: User and InstitutionMembership must belong to the same institution.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="student_profiles",
        verbose_name=_("User Account"),
        help_text=_("Global user identity account associated with this student."),
    )
    membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="student_profiles",
        verbose_name=_("Institution Membership"),
        help_text=_("Institution membership record enforcing the STUDENT role."),
    )
    student_id = models.CharField(
        max_length=50,
        db_index=True,
        verbose_name=_("Student ID / Code"),
        help_text=_("Institution-scoped unique student identifier, e.g. 'ST-2026-1001'."),
    )
    admission_number = models.CharField(
        max_length=50,
        blank=True,
        default="",
        db_index=True,
        verbose_name=_("Admission Number"),
        help_text=_("Official government or institutional admission/registration number."),
    )
    name_bn = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name=_("Name (Bangla)"),
        help_text=_("Full name in Bengali script."),
    )
    name_en = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name=_("Name (English)"),
        help_text=_("Full name in English script."),
    )
    date_of_birth = models.DateField(
        null=True,
        blank=True,
        verbose_name=_("Date of Birth"),
    )
    gender = models.CharField(
        max_length=20,
        choices=Gender.choices,
        default=Gender.UNSPECIFIED,
        blank=True,
        verbose_name=_("Gender"),
    )
    blood_group = models.CharField(
        max_length=10,
        choices=BloodGroup.choices,
        default=BloodGroup.UNKNOWN,
        blank=True,
        verbose_name=_("Blood Group"),
    )
    contact_phone = models.CharField(
        max_length=20,
        blank=True,
        default="",
        verbose_name=_("Student Contact Phone"),
        help_text=_(
            "Optional student contact number. Not used for authentication or guardian notifications."
        ),
    )
    emergency_contact = models.CharField(
        max_length=30,
        blank=True,
        default="",
        verbose_name=_("Emergency Contact Phone"),
    )
    address = models.TextField(
        blank=True,
        default="",
        verbose_name=_("Residential Address"),
    )
    status = models.CharField(
        max_length=20,
        choices=StudentStatus.choices,
        default=StudentStatus.ACTIVE,
        db_index=True,
        verbose_name=_("Lifecycle Status"),
    )
    is_archived = models.BooleanField(
        default=False,
        db_index=True,
        verbose_name=_("Is Archived"),
        help_text=_("Flag indicating whether the student profile is archived."),
    )
    archived_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name=_("Archived At"),
    )
    archived_reason = models.TextField(
        blank=True,
        default="",
        verbose_name=_("Archived Reason"),
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        verbose_name=_("Additional Metadata"),
        help_text=_("Extensible metadata dictionary for future NCTB or board requirements."),
    )

    class Meta:
        db_table = "student_profiles"
        ordering = ["student_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "student_id"],
                name="unique_institution_student_id",
            ),
            models.UniqueConstraint(
                fields=["institution", "user"],
                name="unique_institution_student_user",
            ),
            models.UniqueConstraint(
                fields=["institution", "admission_number"],
                condition=~models.Q(admission_number=""),
                name="unique_institution_admission_number",
            ),
        ]
        indexes = [
            models.Index(fields=["institution", "status"], name="idx_stu_inst_status"),
            models.Index(fields=["institution", "student_id"], name="idx_stu_inst_code"),
            models.Index(fields=["institution", "is_archived"], name="idx_stu_inst_archived"),
            models.Index(fields=["institution", "admission_number"], name="idx_stu_inst_adm"),
        ]

    def __str__(self) -> str:
        name = self.display_name
        return f"{self.student_id} - {name}"

    @property
    def display_name(self) -> str:
        """Return the best available display name for the student."""
        if self.name_bn and self.name_en:
            return f"{self.name_bn} ({self.name_en})"
        if self.name_bn:
            return self.name_bn
        if self.name_en:
            return self.name_en
        if self.user and self.user.name:
            return self.user.name
        return self.student_id

    @property
    def enrollments(self):
        """Query historical academic enrollments for this student within this institution."""
        from apps.academic.models import Enrollment

        return Enrollment.all_objects.filter(
            institution_id=self.institution_id,
            student_id=self.user_id,
        ).order_by("-academic_year__start_date")

    @property
    def active_enrollment(self):
        """Return the current active enrollment, using a prefetched relation when available."""
        from apps.academic.constants import EnrollmentStatus
        from apps.academic.models import Enrollment

        cache = getattr(self.user, "_prefetched_objects_cache", {})
        if "academic_enrollments" in cache:
            for enrollment in cache["academic_enrollments"]:
                if (
                    enrollment.institution_id == self.institution_id
                    and enrollment.status == EnrollmentStatus.ACTIVE
                ):
                    return enrollment
            return None

        return (
            Enrollment.all_objects.filter(
                institution_id=self.institution_id,
                student_id=self.user_id,
                status=EnrollmentStatus.ACTIVE,
            )
            .select_related("class_grade", "academic_year")
            .first()
        )

    @property
    def guardian_links(self):
        """Query guardian links for this student within this institution."""
        from apps.users.models import StudentGuardian

        return StudentGuardian.all_objects.filter(
            institution_id=self.institution_id,
            student_id=self.user_id,
        ).select_related("guardian")

    def guardian_links_list(self):
        """Return guardian links, using a prefetched relation when available."""
        cache = getattr(self.user, "_prefetched_objects_cache", {})
        if "guardian_links" in cache:
            return [
                link
                for link in cache["guardian_links"]
                if link.institution_id == self.institution_id
            ]
        return list(self.guardian_links)

    def clean(self) -> None:
        super().clean()
        if self.date_of_birth:
            dob = self.date_of_birth
            if isinstance(dob, str):
                try:
                    dob = datetime.date.fromisoformat(dob)
                except ValueError as exc:
                    raise ValidationError({"date_of_birth": _("Invalid date format.")}) from exc
            if dob > timezone.now().date():
                raise ValidationError(
                    {"date_of_birth": _("Date of birth cannot be in the future.")}
                )

        # Verify membership consistency
        if self.membership_id:
            if self.membership.institution_id != self.institution_id:
                raise ValidationError(
                    {"membership": _("Membership belongs to a different institution.")}
                )
            if self.membership.user_id != self.user_id:
                raise ValidationError(
                    {"membership": _("Membership user does not match profile user.")}
                )
            if self.membership.role != UserRole.STUDENT:
                raise ValidationError(
                    {"membership": _("StudentProfile membership must have the STUDENT role.")}
                )
        elif self.user_id and self.institution_id:
            from apps.users.models import InstitutionMembership

            mem = InstitutionMembership.all_objects.filter(
                user_id=self.user_id, institution_id=self.institution_id
            ).first()
            if not mem:
                raise ValidationError({"user": _("User has no membership in this institution.")})
            if mem.role != UserRole.STUDENT:
                raise ValidationError(
                    {"membership": _("User does not have a STUDENT membership role.")}
                )

    def archive(self, reason: str = "") -> None:
        """Safely archive this student profile while strictly preserving historical enrollments.

        In accordance with DEC-05 and PRD requirements, past academic records,
        grades, marks, and attendance events are preserved indefinitely.
        """
        self.is_archived = True
        self.status = StudentStatus.ARCHIVED
        self.archived_at = timezone.now()
        self.archived_reason = reason
        self.save()
