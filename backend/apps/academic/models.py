"""Data models for Academic Structure, Years, Classes/Batches, Holidays, and Enrollment History (OCE-37).

Derived from:
- DEC-05 Academic Structure: Academic Year, Sections, Enrollment History, Holidays
- D06 Database Design Section 4 (academic_years, classes, sections, holidays, enrollments)
- D05 Business Rules Section 3 (Institution types, Academic setup, Active year, Archival)
- PRD Addendum v1.1
"""

from __future__ import annotations

import secrets
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.db.models.functions import Lower
from django.utils.text import slugify
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import InstitutionType, TenantScopedModel

from .constants import (
    AcademicYearStatus,
    ClassType,
    EnrollmentStatus,
    HolidayType,
)


class AcademicYear(TenantScopedModel):
    """Academic year lifecycle tracking for Schools and Solo Coaching Centers (DEC-05, D06 4.1).

    Invariants:
    - Strictly scoped to tenant via TenantScopedModel (institution_id).
    - end_date >= start_date.
    - (institution_id, name) is unique.
    - Exactly one active academic year per institution at any given time.
    - Safe archival: Historical records associated with completed/archived years remain preserved.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(
        max_length=100,
        db_index=True,
        verbose_name=_("Academic Year Name"),
        help_text=_("e.g. '2026', '2025-2026', or 'Batch 2026'"),
    )
    code = models.SlugField(
        max_length=50,
        blank=True,
        default="",
        verbose_name=_("Code / Slug"),
        help_text=_("Optional unique identifier code, e.g. 'ay-2026'"),
    )
    start_date = models.DateField(
        db_index=True,
        verbose_name=_("Start Date"),
    )
    end_date = models.DateField(
        db_index=True,
        verbose_name=_("End Date"),
    )
    status = models.CharField(
        max_length=20,
        choices=AcademicYearStatus.choices,
        default=AcademicYearStatus.PLANNED,
        db_index=True,
        verbose_name=_("Lifecycle Status"),
    )
    is_active = models.BooleanField(
        default=False,
        db_index=True,
        verbose_name=_("Is Active Year"),
        help_text=_("Designates the current active academic year for operational workflows."),
    )
    description = models.TextField(
        blank=True,
        default="",
        verbose_name=_("Description / Notes"),
    )
    settings = models.JSONField(
        default=dict,
        blank=True,
        verbose_name=_("Year-Specific Configuration"),
        help_text=_("Optional metadata: term dates, exam periods, reporting milestones."),
    )

    class Meta:
        db_table = "academic_years"
        ordering = ["-start_date", "name"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="check_academic_year_end_after_start",
            ),
            models.UniqueConstraint(
                fields=["institution", "name"],
                name="unique_institution_academic_year_name",
            ),
            models.UniqueConstraint(
                fields=["institution"],
                condition=models.Q(is_active=True),
                name="unique_active_academic_year_per_institution",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "status", "start_date"], name="idx_ay_inst_stat_start"
            ),
        ]

    def __str__(self) -> str:
        active_tag = " [ACTIVE]" if self.is_active else ""
        return f"{self.name} ({self.start_date.year} - {self.end_date.year}){active_tag}"

    def clean(self) -> None:
        super().clean()
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": _("End date must be on or after start date.")})

    @transaction.atomic
    def activate(self) -> None:
        """Atomically activate this academic year, deactivating any previously active year.

        Enforces the single active academic year invariant per institution.
        """
        # Lock and deactivate any currently active academic year for this tenant
        AcademicYear.all_objects.select_for_update().filter(
            institution_id=self.institution_id,
            is_active=True,
        ).exclude(id=self.id).update(
            is_active=False,
            status=AcademicYearStatus.COMPLETED,
        )

        self.is_active = True
        self.status = AcademicYearStatus.ACTIVE
        self.save(update_fields=["is_active", "status", "updated_at"])

    def archive(self) -> None:
        """Safely transition academic year to ARCHIVED."""
        self.is_active = False
        self.status = AcademicYearStatus.ARCHIVED
        self.save(update_fields=["is_active", "status", "updated_at"])

    def complete(self) -> None:
        """Safely transition academic year to COMPLETED."""
        self.is_active = False
        self.status = AcademicYearStatus.COMPLETED
        self.save(update_fields=["is_active", "status", "updated_at"])


_CLASS_JOIN_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def generate_class_join_code(institution, class_name: str, class_type: str = "") -> str:
    """Generate a unique join code incorporating the school slug and class slug."""
    from apps.institutions.models import Institution

    inst_slug = (
        slugify(getattr(institution, "code", "") or getattr(institution, "name", ""))[:10].strip(
            "-"
        )
        or "sch"
    )
    default_cls = "batch" if class_type == ClassType.COACHING_BATCH else "cls"
    cls_slug = slugify(class_name)[:12].strip("-") or default_cls
    base = f"{inst_slug}-{cls_slug}"[:55].strip("-")
    while True:
        suffix = "".join(secrets.choice(_CLASS_JOIN_CODE_ALPHABET) for _ in range(4))
        candidate = f"{base}-{suffix}"
        if (
            not AcademicClass.all_objects.filter(join_code=candidate).exists()
            and not Institution.objects.filter(code=candidate).exists()
        ):
            return candidate


class AcademicClass(TenantScopedModel):
    """Represents a School class/grade level or a Solo Coaching Center batch (D06 4.2).

    Invariants:
    - Scoped strictly by institution_id (TenantScopedModel).
    - For SCHOOL: typically class/grade levels (e.g. 'Class 6', 'Class 7', 'Class 10').
    - For COACHING_CENTER: represents distinct study batches (e.g. 'HSC Physics Batch A', 'Medical Admission Morning').
    - Soft archival via `is_active=False` ensures historical enrollment integrity.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(
        max_length=100,
        db_index=True,
        verbose_name=_("Class / Batch Name"),
        help_text=_("e.g. 'Class 7', 'Class 10', 'HSC Physics Batch A'"),
    )
    code = models.SlugField(
        max_length=50,
        blank=True,
        default="",
        verbose_name=_("Code / Slug"),
        help_text=_("Short identifier code, e.g. 'c7', 'batch-phys-a'"),
    )
    join_code = models.SlugField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
        db_index=True,
        verbose_name=_("Class Join Code"),
        help_text=_("Unique join code shared with students to join this class or batch."),
    )
    class_type = models.CharField(
        max_length=32,
        choices=ClassType.choices,
        default=ClassType.CLASS_GRADE,
        db_index=True,
        verbose_name=_("Structure Type"),
    )
    academic_year = models.ForeignKey(
        "academic.AcademicYear",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="classes",
        verbose_name=_("Associated Academic Year"),
        help_text=_("Optional year link for year-specific classes or coaching intakes."),
    )
    sort_order = models.PositiveIntegerField(
        default=0,
        db_index=True,
        verbose_name=_("Sort Order"),
        help_text=_("Determines ascending display order in rosters and navigation."),
    )
    is_active = models.BooleanField(
        default=True,
        db_index=True,
        verbose_name=_("Is Active"),
        help_text=_("False indicates archived class/batch preserved for historical reporting."),
    )
    capacity = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name=_("Student Capacity"),
        help_text=_("Optional maximum enrollment capacity."),
    )
    description = models.TextField(
        blank=True,
        default="",
        verbose_name=_("Description"),
    )

    class Meta:
        db_table = "academic_classes"
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "name", "academic_year"],
                condition=models.Q(academic_year__isnull=False),
                name="unique_institution_class_name_with_year",
            ),
            models.UniqueConstraint(
                fields=["institution", "name"],
                condition=models.Q(academic_year__isnull=True),
                name="unique_institution_class_name_without_year",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "is_active", "sort_order"], name="idx_class_inst_act_sort"
            ),
        ]

    def __str__(self) -> str:
        type_str = " (Batch)" if self.class_type == ClassType.COACHING_BATCH else ""
        return f"{self.name}{type_str}"

    def save(self, *args, **kwargs):
        # Auto-detect class_type from institution type if default was untouched
        if self.institution_id and not getattr(self, "_class_type_explicitly_set", False):
            inst = getattr(self, "institution", None)
            if inst and inst.institution_type == InstitutionType.COACHING_CENTER:
                self.class_type = ClassType.COACHING_BATCH
        if not self.join_code and self.institution_id:
            self.join_code = generate_class_join_code(
                self.institution,
                self.name,
                self.class_type,
            )
        super().save(*args, **kwargs)


class Section(TenantScopedModel):
    """Future-compatible section model (DEC-05, D06 4.3).

    CRITICAL ARCHITECTURAL REQUIREMENT (DEC-05, OCE-37):
    - Preserved in data model for seamless future compatibility without database rewrites.
    - MUST NOT be exposed in Release One UI or public API workflows.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    class_grade = models.ForeignKey(
        "academic.AcademicClass",
        on_delete=models.CASCADE,
        related_name="sections",
        verbose_name=_("Class / Grade"),
    )
    academic_year = models.ForeignKey(
        "academic.AcademicYear",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sections",
        verbose_name=_("Academic Year"),
    )
    name = models.CharField(
        max_length=50,
        db_index=True,
        verbose_name=_("Section Name"),
        help_text=_("e.g. 'A', 'B', 'Padma', 'Meghna'"),
    )
    capacity = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name=_("Capacity"),
    )
    is_active = models.BooleanField(
        default=True,
        db_index=True,
        verbose_name=_("Is Active"),
    )

    class Meta:
        db_table = "academic_sections"
        ordering = ["class_grade", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "class_grade", "name"],
                name="unique_institution_class_section_name",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.class_grade.name} - Section {self.name}"


class Holiday(TenantScopedModel):
    """Institution-specific holiday and academic calendar closure records (DEC-05, D06 5.5).

    Invariants:
    - Scoped strictly by institution_id (TenantScopedModel).
    - end_date >= start_date.
    - Used by attendance reporting to distinguish holidays from unapproved absences.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    academic_year = models.ForeignKey(
        "academic.AcademicYear",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="holidays",
        verbose_name=_("Associated Academic Year"),
    )
    name = models.CharField(
        max_length=150,
        db_index=True,
        verbose_name=_("Holiday Name"),
        help_text=_("e.g. 'Eid-ul-Fitr', 'Pohela Boishakh', 'Independence Day'"),
    )
    start_date = models.DateField(
        db_index=True,
        verbose_name=_("Start Date"),
    )
    end_date = models.DateField(
        db_index=True,
        verbose_name=_("End Date"),
    )
    holiday_type = models.CharField(
        max_length=32,
        choices=HolidayType.choices,
        default=HolidayType.INSTITUTIONAL,
        db_index=True,
        verbose_name=_("Holiday Classification"),
    )
    description = models.TextField(
        blank=True,
        default="",
        verbose_name=_("Description / Notes"),
    )

    class Meta:
        db_table = "academic_holidays"
        ordering = ["start_date"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="check_holiday_end_after_start",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "start_date", "end_date"], name="idx_holiday_inst_dates"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.start_date} to {self.end_date})"

    def clean(self) -> None:
        super().clean()
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError(
                {"end_date": _("Holiday end date must be on or after start date.")}
            )


class Enrollment(TenantScopedModel):
    """Immutable academic enrollment history record (DEC-05, D06 4.7, BR-AC-012).

    Fundamental Rules:
    - Scoped strictly by institution_id (TenantScopedModel).
    - Links a student user to a specific class/batch and academic year.
    - Historical Preservation: Promotion creates a NEW enrollment record linked via
      `previous_enrollment`. The previous class, academic year, and roll number
      are NEVER overwritten or erased.
    - Active Uniqueness: A student may have at most ONE active enrollment per academic year.
    - Roll Number Uniqueness: Active roll numbers are unique per class and academic year.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="academic_enrollments",
        verbose_name=_("Student"),
        help_text=_("The student user account associated with this enrollment record."),
    )
    academic_year = models.ForeignKey(
        "academic.AcademicYear",
        on_delete=models.PROTECT,
        related_name="enrollments",
        verbose_name=_("Academic Year"),
    )
    class_grade = models.ForeignKey(
        "academic.AcademicClass",
        on_delete=models.PROTECT,
        related_name="enrollments",
        verbose_name=_("Class / Batch"),
    )
    section = models.ForeignKey(
        "academic.Section",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="enrollments",
        verbose_name=_("Section (Future-Ready)"),
    )
    roll_number = models.CharField(
        max_length=50,
        blank=True,
        default="",
        db_index=True,
        verbose_name=_("Roll Number"),
        help_text=_("Student roll or seat number in this class/batch."),
    )
    status = models.CharField(
        max_length=20,
        choices=EnrollmentStatus.choices,
        default=EnrollmentStatus.ACTIVE,
        db_index=True,
        verbose_name=_("Enrollment Status"),
    )
    start_date = models.DateField(
        db_index=True,
        verbose_name=_("Enrollment Start Date"),
    )
    end_date = models.DateField(
        null=True,
        blank=True,
        verbose_name=_("Enrollment End Date"),
    )
    previous_enrollment = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="subsequent_enrollments",
        verbose_name=_("Prior Academic Enrollment"),
        help_text=_("Points to previous class/year enrollment before promotion or advancement."),
    )
    remarks = models.TextField(
        blank=True,
        default="",
        verbose_name=_("Remarks / Transfer Notes"),
    )

    class Meta:
        db_table = "academic_enrollments"
        ordering = ["-academic_year__start_date", "class_grade__sort_order", "roll_number"]
        constraints = [
            # Exactly one active enrollment per student per academic year
            models.UniqueConstraint(
                fields=["institution", "student", "academic_year"],
                condition=models.Q(status=EnrollmentStatus.ACTIVE),
                name="unique_active_student_year_enrollment",
            ),
            # Roll number unique per class and academic year when set and active
            models.UniqueConstraint(
                fields=["institution", "academic_year", "class_grade", "roll_number"],
                condition=~models.Q(roll_number="") & models.Q(status=EnrollmentStatus.ACTIVE),
                name="unique_active_class_roll_enrollment",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "academic_year", "class_grade", "status"],
                name="idx_enr_inst_yr_cls_stat",
            ),
            models.Index(
                fields=["institution", "student", "start_date"],
                name="idx_enr_inst_stu_date",
            ),
        ]

    def __str__(self) -> str:
        roll_str = f" [Roll {self.roll_number}]" if self.roll_number else ""
        return f"{self.student.name or self.student.phone_number} - {self.class_grade.name} ({self.academic_year.name}){roll_str}"

    def clean(self) -> None:
        super().clean()
        # Verify same-institution integrity
        if self.academic_year and self.academic_year.institution_id != self.institution_id:
            raise ValidationError(
                {"academic_year": _("Academic year belongs to a different institution.")}
            )
        if self.class_grade and self.class_grade.institution_id != self.institution_id:
            raise ValidationError(
                {"class_grade": _("Class / batch belongs to a different institution.")}
            )
        if self.section and self.section.institution_id != self.institution_id:
            raise ValidationError({"section": _("Section belongs to a different institution.")})
        if (
            self.previous_enrollment
            and self.previous_enrollment.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"previous_enrollment": _("Prior enrollment belongs to a different institution.")}
            )
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError(
                {"end_date": _("Enrollment end date cannot be earlier than start date.")}
            )


class Subject(TenantScopedModel):
    """Institution-scoped subject catalogue entry (OCE-39, D53).

    Invariants:
    - Strictly scoped to a tenant via TenantScopedModel (institution_id).
    - ``name`` is case-insensitively unique per institution.
    - ``code`` is unique per institution only when non-blank.
    - Deactivation is soft (``is_active=False``); rows are never hard-deleted here.
    - Subjects are owned by the academic domain; teacher specialisations reference
      them from ``apps.teachers`` without duplicating the catalogue.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(
        max_length=120,
        db_index=True,
        verbose_name=_("Subject Name"),
        help_text=_("Institution-defined subject name, e.g. 'পদার্থবিজ্ঞান' or 'Physics'."),
    )
    code = models.CharField(
        max_length=40,
        blank=True,
        default="",
        db_index=True,
        verbose_name=_("Subject Code"),
        help_text=_("Optional short code, e.g. 'PHY'. Unique per institution when provided."),
    )
    is_active = models.BooleanField(
        default=True,
        db_index=True,
        verbose_name=_("Is Active"),
        help_text=_("Whether the subject is available for new assignments."),
    )

    class Meta:
        db_table = "subjects"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "institution",
                name="unique_institution_subject_name_ci",
            ),
            models.UniqueConstraint(
                fields=["institution", "code"],
                condition=~models.Q(code=""),
                name="unique_institution_subject_code",
            ),
        ]
        indexes = [
            models.Index(fields=["institution", "is_active"], name="idx_subject_inst_active"),
        ]

    def __str__(self) -> str:
        code = f" ({self.code})" if self.code else ""
        return f"{self.name}{code}"


class ClassSubject(TenantScopedModel):
    """Link between a class/batch and a shared subject catalogue entry (D78).

    Invariants:
    - One Subject row is shared across classes; the link is what makes a subject
      part of a given class curriculum.
    - Unique per (institution, class, subject).
    - Deactivation is soft; timetable entries referencing the class+subject are
      never deleted by this model.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    academic_class = models.ForeignKey(
        AcademicClass,
        on_delete=models.CASCADE,
        related_name="class_subjects",
        verbose_name=_("Class / Batch"),
    )
    subject = models.ForeignKey(
        Subject,
        on_delete=models.PROTECT,
        related_name="class_links",
        verbose_name=_("Subject"),
    )
    is_active = models.BooleanField(default=True, db_index=True, verbose_name=_("Is Active"))
    deactivated_at = models.DateTimeField(null=True, blank=True, verbose_name=_("Deactivated At"))

    class Meta:
        db_table = "class_subjects"
        ordering = ["academic_class__sort_order", "academic_class__name", "subject__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "academic_class", "subject"],
                name="unique_institution_class_subject",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "academic_class", "is_active"],
                name="idx_cs_inst_class_active",
            ),
            models.Index(fields=["institution", "subject"], name="idx_cs_inst_subject"),
        ]

    def __str__(self) -> str:
        return f"{self.academic_class_id} -> {self.subject_id}"

    def clean(self) -> None:
        super().clean()
        if self.academic_class_id and self.academic_class.institution_id != self.institution_id:
            raise ValidationError(
                {"academic_class": _("Class belongs to a different institution.")}
            )
        if self.subject_id and self.subject.institution_id != self.institution_id:
            raise ValidationError({"subject": _("Subject belongs to a different institution.")})


class ClassSubjectTeacher(TenantScopedModel):
    """Teacher eligibility for a class-subject link (D78).

    Schedule (weekday/period) intentionally lives only in the timetable; this
    model answers "who may teach this subject in this class".
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    class_subject = models.ForeignKey(
        ClassSubject,
        on_delete=models.CASCADE,
        related_name="teachers",
        verbose_name=_("Class Subject"),
    )
    teacher_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.CASCADE,
        related_name="class_subject_assignments",
        verbose_name=_("Teacher Membership"),
    )
    is_active = models.BooleanField(default=True, db_index=True, verbose_name=_("Is Active"))
    deactivated_at = models.DateTimeField(null=True, blank=True, verbose_name=_("Deactivated At"))

    class Meta:
        db_table = "class_subject_teachers"
        ordering = ["class_subject_id", "teacher_membership_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "class_subject", "teacher_membership"],
                name="unique_institution_class_subject_teacher",
            ),
        ]
        indexes = [
            models.Index(
                fields=["institution", "teacher_membership", "is_active"],
                name="idx_cst_inst_teacher_active",
            ),
            models.Index(
                fields=["institution", "class_subject", "is_active"],
                name="idx_cst_inst_cs_active",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.class_subject_id} -> teacher {self.teacher_membership_id}"

    def clean(self) -> None:
        super().clean()
        if self.class_subject_id and self.class_subject.institution_id != self.institution_id:
            raise ValidationError(
                {"class_subject": _("Class subject belongs to a different institution.")}
            )
        if (
            self.teacher_membership_id
            and self.teacher_membership.institution_id != self.institution_id
        ):
            raise ValidationError(
                {"teacher_membership": _("Membership belongs to a different institution.")}
            )
