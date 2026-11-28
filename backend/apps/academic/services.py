"""Domain services for Academic Structure operations, promotions, and lifecycle rules (OCE-37)."""

from __future__ import annotations

import datetime
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.common.audit.services import record_audit_event
from apps.common.exceptions import ConflictError, ResourceInUse
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole

from .constants import (
    AcademicYearStatus,
    ClassType,
    EnrollmentStatus,
    HolidayType,
)
from .models import (
    AcademicClass,
    AcademicYear,
    ClassSubject,
    ClassSubjectTeacher,
    Enrollment,
    Holiday,
    Section,
    Subject,
)


class AcademicYearService:
    """Service managing academic year lifecycle, active year rules, and archival."""

    @staticmethod
    def create_academic_year(
        institution: Institution,
        *,
        name: str,
        start_date: datetime.date,
        end_date: datetime.date,
        code: str = "",
        is_active: bool = False,
        description: str = "",
        settings: dict[str, Any] | None = None,
        actor_user: User | None = None,
    ) -> AcademicYear:
        """Create a new academic year for an institution."""
        if end_date < start_date:
            raise ValidationError({"end_date": _("End date must be on or after start date.")})

        with transaction.atomic():
            if is_active:
                # Deactivate any currently active academic year
                AcademicYear.all_objects.select_for_update().filter(
                    institution=institution,
                    is_active=True,
                ).update(is_active=False, status=AcademicYearStatus.COMPLETED)

            academic_year = AcademicYear(
                institution=institution,
                name=name,
                code=code,
                start_date=start_date,
                end_date=end_date,
                status=AcademicYearStatus.ACTIVE if is_active else AcademicYearStatus.PLANNED,
                is_active=is_active,
                description=description,
                settings=settings or {},
            )
            academic_year.save()

            record_audit_event(
                action_code="academic_year.created",
                entity_type="AcademicYear",
                entity_id=str(academic_year.id),
                institution=institution,
                actor_user=actor_user,
                metadata={
                    "name": name,
                    "start_date": str(start_date),
                    "end_date": str(end_date),
                    "is_active": is_active,
                },
            )

        return academic_year

    @staticmethod
    def activate_academic_year(
        academic_year: AcademicYear,
        *,
        actor_user: User | None = None,
    ) -> AcademicYear:
        """Atomically activate an academic year and transition prior active year."""
        with transaction.atomic():
            academic_year.activate()
            record_audit_event(
                action_code="academic_year.activated",
                entity_type="AcademicYear",
                entity_id=str(academic_year.id),
                institution=academic_year.institution,
                actor_user=actor_user,
                metadata={"academic_year_id": str(academic_year.id), "name": academic_year.name},
            )
        return academic_year

    @staticmethod
    def archive_academic_year(
        academic_year: AcademicYear,
        *,
        actor_user: User | None = None,
    ) -> AcademicYear:
        """Safely transition academic year to ARCHIVED."""
        academic_year.archive()
        record_audit_event(
            action_code="academic_year.archived",
            entity_type="AcademicYear",
            entity_id=str(academic_year.id),
            institution=academic_year.institution,
            actor_user=actor_user,
            metadata={"academic_year_id": str(academic_year.id), "name": academic_year.name},
        )
        return academic_year

    @staticmethod
    def get_active_academic_year(institution: Institution) -> AcademicYear | None:
        """Retrieve the currently active academic year for an institution."""
        return AcademicYear.all_objects.filter(
            institution=institution,
            is_active=True,
        ).first()


class AcademicClassService:
    """Service managing Class/Grade (Schools) and Batch (Coaching Centers) structures."""

    @staticmethod
    def create_class(
        institution: Institution,
        *,
        name: str,
        code: str = "",
        class_type: str | None = None,
        academic_year: AcademicYear | None = None,
        sort_order: int = 0,
        is_active: bool = True,
        capacity: int | None = None,
        description: str = "",
        actor_user: User | None = None,
    ) -> AcademicClass:
        """Create a new class or coaching batch structure."""
        if not class_type:
            if institution.institution_type == InstitutionType.COACHING_CENTER:
                class_type = ClassType.COACHING_BATCH
            else:
                class_type = ClassType.CLASS_GRADE

        if academic_year and academic_year.institution_id != institution.id:
            raise ValidationError(
                {"academic_year": _("Academic year belongs to a different institution.")}
            )

        academic_class = AcademicClass(
            institution=institution,
            name=name,
            code=code,
            class_type=class_type,
            academic_year=academic_year,
            sort_order=sort_order,
            is_active=is_active,
            capacity=capacity,
            description=description,
        )
        academic_class.save()

        record_audit_event(
            action_code="academic_class.created",
            entity_type="AcademicClass",
            entity_id=str(academic_class.id),
            institution=institution,
            actor_user=actor_user,
            metadata={"name": name, "class_type": class_type, "is_active": is_active},
        )
        return academic_class

    @staticmethod
    def archive_class(
        academic_class: AcademicClass,
        *,
        actor_user: User | None = None,
    ) -> AcademicClass:
        """Safely soft-archive class/batch without altering historical enrollments."""
        academic_class.is_active = False
        academic_class.save(update_fields=["is_active", "updated_at"])

        record_audit_event(
            action_code="academic_class.archived",
            entity_type="AcademicClass",
            entity_id=str(academic_class.id),
            institution=academic_class.institution,
            actor_user=actor_user,
            metadata={"name": academic_class.name},
        )
        return academic_class


class HolidayService:
    """Service managing institution-specific holidays and closure calendar."""

    @staticmethod
    def create_holiday(
        institution: Institution,
        *,
        name: str,
        start_date: datetime.date,
        end_date: datetime.date,
        holiday_type: str = HolidayType.INSTITUTIONAL,
        academic_year: AcademicYear | None = None,
        description: str = "",
        actor_user: User | None = None,
    ) -> Holiday:
        """Create an institution-specific holiday or calendar closure."""
        if end_date < start_date:
            raise ValidationError({"end_date": _("End date must be on or after start date.")})

        if academic_year and academic_year.institution_id != institution.id:
            raise ValidationError(
                {"academic_year": _("Academic year belongs to a different institution.")}
            )

        holiday = Holiday(
            institution=institution,
            name=name,
            start_date=start_date,
            end_date=end_date,
            holiday_type=holiday_type,
            academic_year=academic_year,
            description=description,
        )
        holiday.save()

        record_audit_event(
            action_code="holiday.created",
            entity_type="Holiday",
            entity_id=str(holiday.id),
            institution=institution,
            actor_user=actor_user,
            metadata={
                "name": name,
                "start_date": str(start_date),
                "end_date": str(end_date),
                "holiday_type": holiday_type,
            },
        )
        return holiday

    @staticmethod
    def is_holiday(institution: Institution, check_date: datetime.date) -> bool:
        """Determine if a given date is an institution holiday."""
        return Holiday.all_objects.filter(
            institution=institution,
            start_date__lte=check_date,
            end_date__gte=check_date,
        ).exists()


class EnrollmentService:
    """Service orchestrating student enrollments, promotions, and immutable history (DEC-05)."""

    @staticmethod
    def enroll_student(
        institution: Institution,
        *,
        student: User,
        academic_year: AcademicYear,
        class_grade: AcademicClass,
        roll_number: str = "",
        start_date: datetime.date | None = None,
        section: Section | None = None,
        remarks: str = "",
        actor_user: User | None = None,
    ) -> Enrollment:
        """Enroll a student in a class/batch for an academic year.

        Enforces:
        - Student has active STUDENT membership in this institution.
        - Academic year and class belong to the same institution.
        - Single active enrollment per student per academic year.
        - Roll number unique within class and year when set.
        """
        if academic_year.institution_id != institution.id:
            raise ValidationError(
                {"academic_year": _("Academic year belongs to a different institution.")}
            )

        if class_grade.institution_id != institution.id:
            raise ValidationError(
                {"class_grade": _("Class / batch belongs to a different institution.")}
            )

        if section and section.institution_id != institution.id:
            raise ValidationError({"section": _("Section belongs to a different institution.")})

        # Verify active student membership in this tenant
        has_active_membership = InstitutionMembership.all_objects.filter(
            institution=institution,
            user=student,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        ).exists()

        if not has_active_membership:
            raise ValidationError(
                {"student": _("User must have an active STUDENT membership in this institution.")}
            )

        start = start_date or academic_year.start_date

        with transaction.atomic():
            # Check for existing active enrollment in this academic year
            existing_active = Enrollment.all_objects.filter(
                institution=institution,
                student=student,
                academic_year=academic_year,
                status=EnrollmentStatus.ACTIVE,
            ).first()

            if existing_active:
                raise ValidationError(
                    {"student": _("Student is already actively enrolled in this academic year.")}
                )

            # Check roll number uniqueness if supplied
            if roll_number:
                roll_conflict = Enrollment.all_objects.filter(
                    institution=institution,
                    academic_year=academic_year,
                    class_grade=class_grade,
                    roll_number=roll_number,
                    status=EnrollmentStatus.ACTIVE,
                ).exists()
                if roll_conflict:
                    raise ValidationError(
                        {
                            "roll_number": _(
                                f"Roll number '{roll_number}' is already assigned in this class and year."
                            )
                        }
                    )

            enrollment = Enrollment(
                institution=institution,
                student=student,
                academic_year=academic_year,
                class_grade=class_grade,
                section=section,
                roll_number=roll_number,
                status=EnrollmentStatus.ACTIVE,
                start_date=start,
                remarks=remarks,
            )
            enrollment.save()

            record_audit_event(
                action_code="enrollment.created",
                entity_type="Enrollment",
                entity_id=str(enrollment.id),
                institution=institution,
                actor_user=actor_user,
                metadata={
                    "student_id": student.id,
                    "academic_year_id": str(academic_year.id),
                    "class_grade_id": str(class_grade.id),
                    "roll_number": roll_number,
                },
            )

        return enrollment

    @staticmethod
    def promote_student(
        enrollment: Enrollment,
        *,
        target_academic_year: AcademicYear,
        target_class_grade: AcademicClass,
        new_roll_number: str | None = None,
        effective_date: datetime.date | None = None,
        section: Section | None = None,
        remarks: str = "",
        actor_user: User | None = None,
    ) -> Enrollment:
        """Promote a student to a new class and academic year (DEC-05, D06 4.7, BR-AC-012).

        CRITICAL ARCHITECTURAL INVARIANT:
        - Creates a NEW Enrollment record linked to the previous one via `previous_enrollment`.
        - Updates the prior enrollment to status `PROMOTED` with `end_date = effective_date`.
        - The prior class, year, and roll number are NEVER overwritten.
        """
        inst_id = enrollment.institution_id

        if target_academic_year.institution_id != inst_id:
            raise ValidationError(
                {
                    "target_academic_year": _(
                        "Target academic year belongs to a different institution."
                    )
                }
            )

        if target_class_grade.institution_id != inst_id:
            raise ValidationError(
                {
                    "target_class_grade": _(
                        "Target class / batch belongs to a different institution."
                    )
                }
            )

        if section and section.institution_id != inst_id:
            raise ValidationError({"section": _("Section belongs to a different institution.")})

        roll = new_roll_number if new_roll_number is not None else enrollment.roll_number
        eff_date = effective_date or target_academic_year.start_date

        with transaction.atomic():
            # Check if student is already enrolled in target year
            if Enrollment.all_objects.filter(
                institution_id=inst_id,
                student=enrollment.student,
                academic_year=target_academic_year,
                status=EnrollmentStatus.ACTIVE,
            ).exists():
                raise ValidationError(
                    {
                        "student": _(
                            "Student is already actively enrolled in the target academic year."
                        )
                    }
                )

            # Check roll number uniqueness in target class/year
            if roll:
                roll_conflict = Enrollment.all_objects.filter(
                    institution_id=inst_id,
                    academic_year=target_academic_year,
                    class_grade=target_class_grade,
                    roll_number=roll,
                    status=EnrollmentStatus.ACTIVE,
                ).exists()
                if roll_conflict:
                    raise ValidationError(
                        {
                            "roll_number": _(
                                f"Roll number '{roll}' is already assigned in target class and year."
                            )
                        }
                    )

            # 1. Update prior enrollment to PROMOTED without modifying class/roll
            enrollment.status = EnrollmentStatus.PROMOTED
            enrollment.end_date = eff_date
            enrollment.save(update_fields=["status", "end_date", "updated_at"])

            # 2. Create brand-new promotion enrollment record
            new_enrollment = Enrollment(
                institution_id=inst_id,
                student=enrollment.student,
                academic_year=target_academic_year,
                class_grade=target_class_grade,
                section=section,
                roll_number=roll,
                status=EnrollmentStatus.ACTIVE,
                start_date=eff_date,
                previous_enrollment=enrollment,
                remarks=remarks
                or f"Promoted from {enrollment.class_grade.name} ({enrollment.academic_year.name})",
            )
            new_enrollment.save()

            record_audit_event(
                action_code="enrollment.promoted",
                entity_type="Enrollment",
                entity_id=str(new_enrollment.id),
                institution=enrollment.institution,
                actor_user=actor_user,
                metadata={
                    "student_id": enrollment.student_id,
                    "previous_enrollment_id": str(enrollment.id),
                    "from_class": enrollment.class_grade.name,
                    "from_year": enrollment.academic_year.name,
                    "to_class": target_class_grade.name,
                    "to_year": target_academic_year.name,
                    "new_roll_number": roll,
                },
            )

        return new_enrollment

    @staticmethod
    def bulk_promote_class(
        institution: Institution,
        *,
        source_class: AcademicClass,
        source_academic_year: AcademicYear,
        target_class: AcademicClass,
        target_academic_year: AcademicYear,
        student_ids: list[int] | None = None,
        effective_date: datetime.date | None = None,
        actor_user: User | None = None,
    ) -> list[Enrollment]:
        """Bulk promote active students from one class/year to a target class/year."""
        qs = Enrollment.all_objects.filter(
            institution=institution,
            class_grade=source_class,
            academic_year=source_academic_year,
            status=EnrollmentStatus.ACTIVE,
        )
        if student_ids:
            qs = qs.filter(student_id__in=student_ids)

        promoted: list[Enrollment] = []
        with transaction.atomic():
            for enr in qs.select_related("student", "class_grade", "academic_year"):
                new_enr = EnrollmentService.promote_student(
                    enr,
                    target_academic_year=target_academic_year,
                    target_class_grade=target_class,
                    effective_date=effective_date,
                    actor_user=actor_user,
                )
                promoted.append(new_enr)

        return promoted

    @staticmethod
    def withdraw_student(
        enrollment: Enrollment,
        *,
        effective_date: datetime.date | None = None,
        remarks: str = "",
        actor_user: User | None = None,
    ) -> Enrollment:
        """Mark student enrollment as WITHDRAWN."""
        enrollment.status = EnrollmentStatus.WITHDRAWN
        enrollment.end_date = effective_date or timezone.now().date()
        if remarks:
            enrollment.remarks = f"{enrollment.remarks}\nWithdrawn: {remarks}".strip()
        enrollment.save(update_fields=["status", "end_date", "remarks", "updated_at"])

        record_audit_event(
            action_code="enrollment.withdrawn",
            entity_type="Enrollment",
            entity_id=str(enrollment.id),
            institution=enrollment.institution,
            actor_user=actor_user,
            metadata={"student_id": enrollment.student_id, "remarks": remarks},
        )
        return enrollment


class SubjectService:
    """Tenant-scoped subject catalogue operations (OCE-39 / D53)."""

    @staticmethod
    @transaction.atomic
    def create_subject(
        institution: Institution,
        *,
        name: str,
        code: str = "",
        is_active: bool = True,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> Subject:
        """Create a subject with per-institution name/code uniqueness."""
        clean_name = name.strip()
        clean_code = code.strip()

        if Subject.all_objects.filter(institution=institution, name__iexact=clean_name).exists():
            raise ConflictError(
                {"name": _("A subject with this name already exists in this institution.")}
            )
        if (
            clean_code
            and Subject.all_objects.filter(institution=institution, code=clean_code).exists()
        ):
            raise ConflictError(
                {"code": _("A subject with this code already exists in this institution.")}
            )

        subject = Subject.all_objects.create(
            institution=institution,
            name=clean_name,
            code=clean_code,
            is_active=is_active,
        )

        record_audit_event(
            action_code="subject.create",
            entity_type="subject",
            entity_id=str(subject.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "name": subject.name,
                "code": subject.code,
                "is_active": subject.is_active,
            },
        )
        return subject

    @staticmethod
    @transaction.atomic
    def update_subject(
        subject: Subject,
        *,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
        **update_fields: Any,
    ) -> Subject:
        """Update subject fields with uniqueness validation and audit coverage."""
        before_data = {
            "name": subject.name,
            "code": subject.code,
            "is_active": subject.is_active,
        }

        if "name" in update_fields:
            clean_name = (update_fields["name"] or "").strip()
            if not clean_name:
                raise ValidationError({"name": _("Subject name is required.")})
            if (
                Subject.all_objects.filter(institution=subject.institution, name__iexact=clean_name)
                .exclude(id=subject.id)
                .exists()
            ):
                raise ConflictError(
                    {"name": _("A subject with this name already exists in this institution.")}
                )
            subject.name = clean_name

        if "code" in update_fields:
            clean_code = (update_fields["code"] or "").strip()
            if (
                clean_code
                and Subject.all_objects.filter(institution=subject.institution, code=clean_code)
                .exclude(id=subject.id)
                .exists()
            ):
                raise ConflictError(
                    {"code": _("A subject with this code already exists in this institution.")}
                )
            subject.code = clean_code

        if "is_active" in update_fields:
            subject.is_active = bool(update_fields["is_active"])

        subject.save()

        record_audit_event(
            action_code="subject.update",
            entity_type="subject",
            entity_id=str(subject.id),
            institution=subject.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before_data,
            after_data={
                "name": subject.name,
                "code": subject.code,
                "is_active": subject.is_active,
            },
        )
        return subject

    @staticmethod
    @transaction.atomic
    def deactivate_subject(
        subject: Subject,
        *,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> Subject:
        """Soft deactivate a subject while retaining assignment history."""
        before_active = subject.is_active
        subject.is_active = False
        subject.save(update_fields=["is_active", "updated_at"])

        record_audit_event(
            action_code="subject.deactivate",
            entity_type="subject",
            entity_id=str(subject.id),
            institution=subject.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data={"is_active": before_active},
            after_data={"is_active": subject.is_active},
        )
        return subject


class ClassSubjectService:
    """Class curriculum links and eligible teachers (D78 / OCE-148).

    Subjects stay in the institution-wide catalogue; ``ClassSubject`` is the
    reusable link that makes one subject part of several class curricula.
    Timetable entries are never deleted here: deactivation is blocked with the
    affected rows returned to the caller when timetable data depends on it.
    """

    TEACHING_ROLES = (UserRole.TEACHER, UserRole.HEAD_TEACHER)

    @staticmethod
    def _timetable_entries(
        class_subject: ClassSubject, teacher_membership_id: int | None = None
    ) -> list[dict[str, Any]]:
        from apps.timetables.models import TimetableAssignment, Weekday

        queryset = TimetableAssignment.all_objects.filter(
            institution_id=class_subject.institution_id,
            academic_class_id=class_subject.academic_class_id,
            subject_id=class_subject.subject_id,
        ).select_related("period", "teacher_membership__user", "academic_class")
        if teacher_membership_id is not None:
            queryset = queryset.filter(teacher_membership_id=teacher_membership_id)
        weekday_labels = dict(Weekday.choices)
        entries = []
        for assignment in queryset.order_by("weekday", "period__period_number"):
            entries.append(
                {
                    "id": str(assignment.id),
                    "class_name": assignment.academic_class.name,
                    "subject_id": str(assignment.subject_id),
                    "teacher_membership_id": assignment.teacher_membership_id,
                    "teacher_name": assignment.teacher_membership.user.name,
                    "weekday": assignment.weekday,
                    "weekday_label": str(
                        weekday_labels.get(assignment.weekday, assignment.weekday)
                    ),
                    "period_name": assignment.period.name,
                    "start_time": assignment.period.start_time.isoformat(),
                    "end_time": assignment.period.end_time.isoformat(),
                    "effective_from": assignment.effective_from.isoformat()
                    if assignment.effective_from
                    else None,
                    "effective_to": assignment.effective_to.isoformat()
                    if assignment.effective_to
                    else None,
                }
            )
        return entries

    @classmethod
    @transaction.atomic
    def create_class_subject(
        cls,
        institution: Institution,
        *,
        class_id,
        subject_id=None,
        name: str = "",
        code: str = "",
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ClassSubject:
        academic_class = (
            AcademicClass.all_objects.filter(institution=institution, id=class_id)
            .select_for_update()
            .first()
        )
        if academic_class is None:
            raise ValidationError({"class_id": _("Class not found.")})

        if subject_id is not None:
            subject = Subject.all_objects.filter(institution=institution, id=subject_id).first()
            if subject is None:
                raise ValidationError({"subject_id": _("Subject not found.")})
        else:
            if not name:
                raise ValidationError({"name": _("Subject name is required.")})
            subject = Subject.all_objects.filter(
                institution=institution, name__iexact=name.strip()
            ).first()
            if subject is None:
                subject = SubjectService.create_subject(
                    institution=institution,
                    name=name,
                    code=code,
                    actor_user=actor_user,
                    actor_membership=actor_membership,
                    request_id=request_id,
                    ip_address=ip_address,
                )
            elif not subject.is_active:
                raise ConflictError(
                    {"subject_id": _("This subject exists but is inactive. Reactivate it first.")}
                )

        if not subject.is_active:
            raise ValidationError({"subject_id": _("Subject is not active.")})

        existing = ClassSubject.all_objects.filter(
            institution=institution, academic_class=academic_class, subject=subject
        ).first()
        if existing is not None:
            if existing.is_active:
                raise ConflictError(
                    {
                        "subject_id": _(
                            "This subject is already linked to the selected class. "
                            "Reactivate the existing link or edit it instead."
                        )
                    }
                )
            raise ConflictError(
                {
                    "subject_id": _(
                        "This subject was previously linked to the class and is inactive. "
                        "Reactivate the existing link instead of creating a duplicate."
                    )
                }
            )

        link = ClassSubject.all_objects.create(
            institution=institution,
            academic_class=academic_class,
            subject=subject,
            is_active=True,
        )
        record_audit_event(
            action_code="class_subject.created",
            entity_type="class_subject",
            entity_id=str(link.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "class_id": str(academic_class.id),
                "subject_id": str(subject.id),
                "is_active": True,
            },
        )
        return link

    @classmethod
    @transaction.atomic
    def set_active(
        cls,
        class_subject: ClassSubject,
        *,
        is_active: bool,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ClassSubject:
        class_subject = ClassSubject.all_objects.select_for_update().get(pk=class_subject.pk)
        if class_subject.is_active == is_active:
            return class_subject
        if not is_active:
            entries = cls._timetable_entries(class_subject)
            if entries:
                raise ResourceInUse(
                    _(
                        "This class-subject still has timetable entries. Remove or reschedule "
                        "them before deactivating it."
                    ),
                    code="CLASS_SUBJECT_IN_USE",
                    affected_entries=entries,
                )
            class_subject.is_active = False
            class_subject.deactivated_at = timezone.now()
        else:
            class_subject.is_active = True
            class_subject.deactivated_at = None
        class_subject.save(update_fields=["is_active", "deactivated_at", "updated_at"])
        record_audit_event(
            action_code="class_subject.updated",
            entity_type="class_subject",
            entity_id=str(class_subject.id),
            institution_id=class_subject.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={"is_active": class_subject.is_active},
        )
        return class_subject

    @classmethod
    @transaction.atomic
    def assign_teacher(
        cls,
        class_subject: ClassSubject,
        *,
        teacher_membership_id: int,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ClassSubjectTeacher:
        class_subject = ClassSubject.all_objects.select_for_update().get(pk=class_subject.pk)
        if not class_subject.is_active:
            raise ConflictError(
                {"class_subject": _("Reactivate this class-subject before assigning teachers.")}
            )
        teacher = InstitutionMembership.all_objects.filter(
            institution_id=class_subject.institution_id, id=teacher_membership_id
        ).first()
        if teacher is None:
            raise ValidationError({"teacher_membership_id": _("Teacher membership not found.")})
        if teacher.role not in cls.TEACHING_ROLES:
            raise ValidationError({"teacher_membership_id": _("Teacher role is required.")})
        if teacher.status != MembershipStatus.ACTIVE:
            raise ValidationError({"teacher_membership_id": _("Teacher membership is inactive.")})

        existing = ClassSubjectTeacher.all_objects.filter(
            institution_id=class_subject.institution_id,
            class_subject=class_subject,
            teacher_membership=teacher,
        ).first()
        if existing is not None and existing.is_active:
            raise ConflictError(
                {"teacher_membership_id": _("This teacher is already assigned to this subject.")}
            )
        if existing is not None:
            existing.is_active = True
            existing.deactivated_at = None
            existing.save(update_fields=["is_active", "deactivated_at", "updated_at"])
            assignment = existing
        else:
            assignment = ClassSubjectTeacher.all_objects.create(
                institution_id=class_subject.institution_id,
                class_subject=class_subject,
                teacher_membership=teacher,
                is_active=True,
            )
        record_audit_event(
            action_code="class_subject.teacher.assigned",
            entity_type="class_subject_teacher",
            entity_id=str(assignment.id),
            institution_id=class_subject.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "class_subject_id": str(class_subject.id),
                "teacher_membership_id": teacher.id,
            },
        )
        return assignment

    @classmethod
    @transaction.atomic
    def unassign_teacher(
        cls,
        class_subject: ClassSubject,
        *,
        teacher_membership_id: int,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ClassSubjectTeacher:
        class_subject = ClassSubject.all_objects.select_for_update().get(pk=class_subject.pk)
        assignment = (
            ClassSubjectTeacher.all_objects.select_for_update()
            .filter(
                institution_id=class_subject.institution_id,
                class_subject=class_subject,
                teacher_membership_id=teacher_membership_id,
                is_active=True,
            )
            .first()
        )
        if assignment is None:
            raise ValidationError(
                {"teacher_membership_id": _("Active teacher assignment not found.")}
            )
        entries = cls._timetable_entries(class_subject, teacher_membership_id)
        if entries:
            raise ResourceInUse(
                _(
                    "This teacher still has timetable entries for this class and subject. "
                    "Remove or reschedule them before unassigning the teacher."
                ),
                code="CLASS_SUBJECT_TEACHER_IN_USE",
                affected_entries=entries,
            )
        assignment.is_active = False
        assignment.deactivated_at = timezone.now()
        assignment.save(update_fields=["is_active", "deactivated_at", "updated_at"])
        record_audit_event(
            action_code="class_subject.teacher.unassigned",
            entity_type="class_subject_teacher",
            entity_id=str(assignment.id),
            institution_id=class_subject.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data={
                "class_subject_id": str(class_subject.id),
                "teacher_membership_id": teacher_membership_id,
            },
        )
        return assignment
