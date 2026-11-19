"""Timetable services and leave-routing integration (OCE-57 / M5.21)."""

from __future__ import annotations

from typing import Any

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Q, QuerySet
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Subject
from apps.attendance.models import AttendancePeriod
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.students.models import StudentProfile
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole

from .models import TimetableAssignment

MANAGE_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)
TEACHING_ROLES = (UserRole.TEACHER, UserRole.HEAD_TEACHER)


def _payload(assignment: TimetableAssignment) -> dict[str, Any]:
    return {
        "academic_year_id": str(assignment.academic_year_id),
        "class_id": str(assignment.academic_class_id),
        "subject_id": str(assignment.subject_id),
        "teacher_membership_id": assignment.teacher_membership_id,
        "period_id": str(assignment.period_id),
        "weekday": assignment.weekday,
        "effective_from": assignment.effective_from.isoformat()
        if assignment.effective_from
        else None,
        "effective_to": assignment.effective_to.isoformat() if assignment.effective_to else None,
    }


class TimetableService:
    @classmethod
    def scoped_queryset(
        cls,
        institution: Institution,
        user: User,
        membership: InstitutionMembership,
    ) -> QuerySet[TimetableAssignment]:
        queryset = TimetableAssignment.all_objects.filter(institution=institution).select_related(
            "academic_year",
            "academic_class",
            "subject",
            "teacher_membership__user",
            "period",
        )
        if membership.role == UserRole.STUDENT:
            class_ids = Enrollment.all_objects.filter(
                institution=institution,
                student=user,
                status=EnrollmentStatus.ACTIVE,
            ).values_list("class_grade_id", flat=True)
            return queryset.filter(academic_class_id__in=class_ids)
        if membership.role == UserRole.TEACHER:
            return queryset.filter(teacher_membership_id=membership.id)
        if membership.role in MANAGE_ROLES:
            return queryset
        return queryset.none()

    @classmethod
    def _validate(
        cls,
        *,
        institution: Institution,
        academic_year: AcademicYear,
        academic_class: AcademicClass,
        subject: Subject,
        teacher_membership: InstitutionMembership,
        period: AttendancePeriod,
        effective_from,
        effective_to,
    ) -> None:
        if not academic_class.is_active:
            raise ValidationError({"class_id": _("Class is not active.")})
        if not subject.is_active:
            raise ValidationError({"subject_id": _("Subject is not active.")})
        if not period.is_active:
            raise ValidationError({"period_id": _("Period is not active.")})
        if academic_class.academic_year_id and academic_class.academic_year_id != academic_year.id:
            raise ValidationError({"class_id": _("Class belongs to a different academic year.")})
        if teacher_membership.role not in TEACHING_ROLES:
            raise ValidationError({"teacher_membership_id": _("Teacher role is required.")})
        if teacher_membership.status != MembershipStatus.ACTIVE:
            raise ValidationError({"teacher_membership_id": _("Teacher membership is inactive.")})
        if effective_from and effective_to and effective_to < effective_from:
            raise ValidationError({"effective_to": _("End date cannot be before start date.")})

    @classmethod
    @transaction.atomic
    def create_assignment(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        academic_year_id,
        class_id,
        subject_id,
        teacher_membership_id,
        period_id,
        weekday: int,
        effective_from=None,
        effective_to=None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> TimetableAssignment:
        if actor_membership.role not in MANAGE_ROLES:
            raise PermissionDenied("Only leadership can manage the timetable.")
        academic_year = AcademicYear.all_objects.filter(
            institution=institution, id=academic_year_id
        ).first()
        academic_class = AcademicClass.all_objects.filter(
            institution=institution, id=class_id
        ).first()
        subject = Subject.all_objects.filter(institution=institution, id=subject_id).first()
        teacher = InstitutionMembership.all_objects.filter(
            institution=institution, id=teacher_membership_id
        ).first()
        period = AttendancePeriod.all_objects.filter(institution=institution, id=period_id).first()
        if not academic_year:
            raise ValidationError({"academic_year_id": _("Academic year not found.")})
        if not academic_class:
            raise ValidationError({"class_id": _("Class not found.")})
        if not subject:
            raise ValidationError({"subject_id": _("Subject not found.")})
        if not teacher:
            raise ValidationError({"teacher_membership_id": _("Teacher membership not found.")})
        if not period:
            raise ValidationError({"period_id": _("Attendance period not found.")})
        if weekday < 0 or weekday > 6:
            raise ValidationError({"weekday": _("Weekday must be 0–6 (Monday–Sunday).")})

        cls._validate(
            institution=institution,
            academic_year=academic_year,
            academic_class=academic_class,
            subject=subject,
            teacher_membership=teacher,
            period=period,
            effective_from=effective_from,
            effective_to=effective_to,
        )

        try:
            assignment = TimetableAssignment.all_objects.create(
                institution=institution,
                academic_year=academic_year,
                academic_class=academic_class,
                subject=subject,
                teacher_membership=teacher,
                period=period,
                weekday=weekday,
                effective_from=effective_from,
                effective_to=effective_to,
            )
        except IntegrityError as exc:
            raise ValidationError(
                {"slot": _("This class or teacher already has a period assigned at that time.")}
            ) from exc

        record_audit_event(
            action_code="timetable.created",
            entity_type="timetable_assignment",
            entity_id=str(assignment.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_payload(assignment),
        )
        return assignment

    @classmethod
    @transaction.atomic
    def update_assignment(
        cls,
        assignment: TimetableAssignment,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        weekday: int | None = None,
        period_id=None,
        subject_id=None,
        teacher_membership_id=None,
        effective_from=None,
        effective_to=None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> TimetableAssignment:
        if actor_membership.role not in MANAGE_ROLES:
            raise PermissionDenied("Only leadership can manage the timetable.")
        before = _payload(assignment)
        if weekday is not None:
            if weekday < 0 or weekday > 6:
                raise ValidationError({"weekday": _("Weekday must be 0–6 (Monday–Sunday).")})
            assignment.weekday = weekday
        if period_id is not None:
            period = AttendancePeriod.all_objects.filter(
                institution_id=assignment.institution_id, id=period_id, is_active=True
            ).first()
            if period is None:
                raise ValidationError({"period_id": _("Active period not found.")})
            assignment.period = period
        if subject_id is not None:
            subject = Subject.all_objects.filter(
                institution_id=assignment.institution_id, id=subject_id, is_active=True
            ).first()
            if subject is None:
                raise ValidationError({"subject_id": _("Active subject not found.")})
            assignment.subject = subject
        if teacher_membership_id is not None:
            teacher = InstitutionMembership.all_objects.filter(
                institution_id=assignment.institution_id,
                id=teacher_membership_id,
                status=MembershipStatus.ACTIVE,
            ).first()
            if teacher is None or teacher.role not in TEACHING_ROLES:
                raise ValidationError({"teacher_membership_id": _("Active teacher not found.")})
            assignment.teacher_membership = teacher
        if effective_from is not None:
            assignment.effective_from = effective_from
        if effective_to is not None:
            assignment.effective_to = effective_to
        assignment.full_clean()
        try:
            assignment.save()
        except IntegrityError as exc:
            raise ValidationError(
                {"slot": _("This class or teacher already has a period assigned at that time.")}
            ) from exc

        record_audit_event(
            action_code="timetable.updated",
            entity_type="timetable_assignment",
            entity_id=str(assignment.id),
            institution_id=assignment.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data=_payload(assignment),
        )
        return assignment

    @classmethod
    @transaction.atomic
    def delete_assignment(
        cls,
        assignment: TimetableAssignment,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> None:
        if actor_membership.role not in MANAGE_ROLES:
            raise PermissionDenied("Only leadership can manage the timetable.")
        payload = _payload(assignment)
        assignment_id = assignment.id
        assignment.delete()
        record_audit_event(
            action_code="timetable.deleted",
            entity_type="timetable_assignment",
            entity_id=str(assignment_id),
            institution_id=assignment.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=payload,
        )

    @classmethod
    def leave_recipients_for_student(
        cls, institution: Institution, student: StudentProfile
    ) -> list[InstitutionMembership]:
        """Resolve class teachers for leave routing, with OCE-46 fallback (D73)."""
        enrollment = (
            Enrollment.all_objects.filter(
                institution=institution,
                student=student.user,
                status=EnrollmentStatus.ACTIVE,
            )
            .select_related("class_grade")
            .first()
        )
        if enrollment is not None:
            today = timezone.localdate()
            assignments = TimetableAssignment.all_objects.filter(
                institution=institution,
                academic_class=enrollment.class_grade,
                academic_year=enrollment.academic_year,
            ).filter(
                Q(effective_from__isnull=True) | Q(effective_from__lte=today),
                Q(effective_to__isnull=True) | Q(effective_to__gte=today),
            )
            teacher_ids = list(
                assignments.values_list("teacher_membership_id", flat=True).distinct()
            )
            if teacher_ids:
                return list(
                    InstitutionMembership.all_objects.filter(
                        institution=institution,
                        id__in=teacher_ids,
                        status=MembershipStatus.ACTIVE,
                    )
                )
        # Preserve OCE-46 interim behavior when no timetable assignments exist.
        return list(
            InstitutionMembership.all_objects.filter(
                institution=institution,
                role__in=TEACHING_ROLES,
                status=MembershipStatus.ACTIVE,
            )
        )
