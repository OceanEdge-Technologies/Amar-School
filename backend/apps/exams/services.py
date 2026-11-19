"""Exam setup services (OCE-41 / M5.5)."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import QuerySet
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.academic.models import AcademicClass, AcademicYear, Subject
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, User, UserRole

from .models import Exam, ExamStatus, ExamType

EXAM_ROLES = (UserRole.TEACHER, UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)
LEADERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)


def _exam_payload(exam: Exam) -> dict[str, Any]:
    return {
        "title": exam.title,
        "exam_type_id": str(exam.exam_type_id),
        "academic_year_id": str(exam.academic_year_id),
        "class_id": str(exam.academic_class_id),
        "subject_id": str(exam.subject_id),
        "exam_date": exam.exam_date.isoformat() if exam.exam_date else None,
        "maximum_marks": str(exam.maximum_marks) if exam.maximum_marks is not None else None,
        "status": exam.status,
    }


class ExamService:
    # ------------------------------------------------------------------
    # Exam types
    # ------------------------------------------------------------------

    @classmethod
    def exam_types_queryset(cls, institution: Institution) -> QuerySet[ExamType]:
        return ExamType.all_objects.filter(institution=institution)

    @classmethod
    @transaction.atomic
    def create_exam_type(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        name: str,
        requires_head_teacher_approval: bool = False,
        is_active: bool = True,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> ExamType:
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can configure exam types.")
        exam_type = ExamType(
            institution=institution,
            name=(name or "").strip(),
            requires_head_teacher_approval=requires_head_teacher_approval,
            is_active=is_active,
        )
        exam_type.full_clean()
        exam_type.save()
        record_audit_event(
            action_code="exam_type.created",
            entity_type="exam_type",
            entity_id=str(exam_type.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "name": exam_type.name,
                "requires_head_teacher_approval": exam_type.requires_head_teacher_approval,
            },
        )
        return exam_type

    @classmethod
    @transaction.atomic
    def update_exam_type(
        cls,
        exam_type: ExamType,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        name: str | None = None,
        requires_head_teacher_approval: bool | None = None,
        is_active: bool | None = None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> ExamType:
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can configure exam types.")
        before = {
            "name": exam_type.name,
            "requires_head_teacher_approval": exam_type.requires_head_teacher_approval,
            "is_active": exam_type.is_active,
        }
        if name is not None:
            exam_type.name = name.strip()
        if requires_head_teacher_approval is not None:
            exam_type.requires_head_teacher_approval = requires_head_teacher_approval
        if is_active is not None:
            exam_type.is_active = is_active
        exam_type.full_clean()
        exam_type.save()
        record_audit_event(
            action_code="exam_type.updated",
            entity_type="exam_type",
            entity_id=str(exam_type.id),
            institution_id=exam_type.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data={
                "name": exam_type.name,
                "requires_head_teacher_approval": exam_type.requires_head_teacher_approval,
                "is_active": exam_type.is_active,
            },
        )
        return exam_type

    # ------------------------------------------------------------------
    # Exams
    # ------------------------------------------------------------------

    @classmethod
    @transaction.atomic
    def create_exam(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        academic_year_id,
        exam_type_id,
        class_id,
        subject_id,
        title: str,
        exam_date=None,
        maximum_marks: Decimal | str | None = None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> Exam:
        if actor_membership.role not in EXAM_ROLES:
            raise PermissionDenied("This role cannot create exams.")

        academic_year = AcademicYear.all_objects.filter(
            institution=institution, id=academic_year_id
        ).first()
        exam_type = ExamType.all_objects.filter(institution=institution, id=exam_type_id).first()
        academic_class = AcademicClass.all_objects.filter(
            institution=institution, id=class_id
        ).first()
        subject = Subject.all_objects.filter(institution=institution, id=subject_id).first()
        if not academic_year:
            raise ValidationError({"academic_year_id": _("Academic year not found.")})
        if not exam_type or not exam_type.is_active:
            raise ValidationError({"exam_type_id": _("Active exam type not found.")})
        if not academic_class or not academic_class.is_active:
            raise ValidationError({"class_id": _("Active class not found.")})
        if not subject or not subject.is_active:
            raise ValidationError({"subject_id": _("Active subject not found.")})
        if academic_class.academic_year_id and academic_class.academic_year_id != academic_year.id:
            raise ValidationError({"class_id": _("Class belongs to a different academic year.")})
        if exam_date and not (academic_year.start_date <= exam_date <= academic_year.end_date):
            raise ValidationError({"exam_date": _("Exam date falls outside the academic year.")})

        if maximum_marks is not None:
            maximum_marks = Decimal(str(maximum_marks))
            if maximum_marks <= 0:
                raise ValidationError({"maximum_marks": _("Maximum marks must be positive.")})

        exam = Exam(
            institution=institution,
            academic_year=academic_year,
            exam_type=exam_type,
            academic_class=academic_class,
            subject=subject,
            title=(title or "").strip(),
            exam_date=exam_date,
            maximum_marks=maximum_marks,
            created_by_membership=actor_membership,
            status=ExamStatus.DRAFT,
        )
        exam.full_clean()
        exam.save()
        record_audit_event(
            action_code="exam.created",
            entity_type="exam",
            entity_id=str(exam.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_exam_payload(exam),
        )
        return exam

    @classmethod
    @transaction.atomic
    def update_exam(
        cls,
        exam: Exam,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        title: str | None = None,
        exam_date=None,
        maximum_marks: Decimal | str | None = None,
        exam_type_id=None,
        subject_id=None,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> Exam:
        if actor_membership.role not in EXAM_ROLES:
            raise PermissionDenied("This role cannot update exams.")
        is_creator = exam.created_by_membership.user_id == actor_user.id
        if not is_creator and actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only the creator or leadership can update this exam.")
        if exam.status != ExamStatus.DRAFT:
            raise ValidationError({"status": _("Only draft exams can be edited.")})

        before = _exam_payload(exam)
        if title is not None:
            clean_title = title.strip()
            if not clean_title:
                raise ValidationError({"title": _("Title is required.")})
            exam.title = clean_title
        if exam_date is not None:
            if not (exam.academic_year.start_date <= exam_date <= exam.academic_year.end_date):
                raise ValidationError(
                    {"exam_date": _("Exam date falls outside the academic year.")}
                )
            exam.exam_date = exam_date
        if maximum_marks is not None:
            value = Decimal(str(maximum_marks))
            if value <= 0:
                raise ValidationError({"maximum_marks": _("Maximum marks must be positive.")})
            exam.maximum_marks = value
        if exam_type_id is not None:
            exam_type = ExamType.all_objects.filter(
                institution_id=exam.institution_id, id=exam_type_id, is_active=True
            ).first()
            if exam_type is None:
                raise ValidationError({"exam_type_id": _("Active exam type not found.")})
            exam.exam_type = exam_type
        if subject_id is not None:
            subject = Subject.all_objects.filter(
                institution_id=exam.institution_id, id=subject_id, is_active=True
            ).first()
            if subject is None:
                raise ValidationError({"subject_id": _("Active subject not found.")})
            exam.subject = subject

        exam.full_clean()
        exam.save()
        record_audit_event(
            action_code="exam.updated",
            entity_type="exam",
            entity_id=str(exam.id),
            institution_id=exam.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before,
            after_data=_exam_payload(exam),
        )
        return exam

    @classmethod
    def scoped_queryset(
        cls,
        institution: Institution,
        user: User,
        membership: InstitutionMembership,
    ) -> QuerySet[Exam]:
        queryset = Exam.all_objects.filter(institution=institution).select_related(
            "exam_type", "academic_year", "academic_class", "subject"
        )
        if membership.role == UserRole.TEACHER:
            queryset = queryset.filter(created_by_membership__user=user)
        return queryset
