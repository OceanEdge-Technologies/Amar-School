"""Exam setup services (OCE-41 / M5.5)."""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import QuerySet
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Subject
from apps.common.audit.services import record_audit_event
from apps.common.outbox.dispatcher import publish_outbox_event
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, User, UserRole

from .models import (
    Exam,
    ExamApproval,
    ExamMark,
    ExamMarkEntryStatus,
    ExamStatus,
    ExamType,
)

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


class MarksService:
    """Marks entry, approval and publication workflow (OCE-42)."""

    @classmethod
    def _percentage(cls, marks: Decimal, maximum: Decimal) -> Decimal:
        return (marks / maximum * Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    @classmethod
    def _ensure_teacher_scope(cls, exam: Exam, actor_user: User, membership) -> None:
        if (
            membership.role == UserRole.TEACHER
            and exam.created_by_membership.user_id != actor_user.id
        ):
            raise PermissionDenied("You cannot modify another teacher's exam.")

    @classmethod
    def _complete_active_marks(cls, exam: Exam) -> dict:
        enrollment_ids = list(
            Enrollment.all_objects.filter(
                institution_id=exam.institution_id,
                class_grade_id=exam.academic_class_id,
                status=EnrollmentStatus.ACTIVE,
            ).values_list("id", flat=True)
        )
        marks = {
            mark.enrollment_id: mark
            for mark in ExamMark.all_objects.filter(exam=exam, enrollment_id__in=enrollment_ids)
        }
        missing = [
            str(enrollment_id) for enrollment_id in enrollment_ids if enrollment_id not in marks
        ]
        incomplete = [
            str(mark.enrollment_id)
            for mark in marks.values()
            if mark.entry_status == ExamMarkEntryStatus.NOT_ENTERED
        ]
        if missing or incomplete:
            raise ValidationError(
                {
                    "marks": _(
                        "All active enrollments must have ENTERED or ABSENT marks before publication."
                    )
                }
            )
        if exam.maximum_marks is None and any(
            mark.entry_status == ExamMarkEntryStatus.ENTERED for mark in marks.values()
        ):
            raise ValidationError(
                {"maximum_marks": _("Maximum marks are required to calculate percentages.")}
            )
        return marks

    @classmethod
    def roster(cls, exam: Exam) -> list[dict]:
        enrollments = (
            Enrollment.all_objects.filter(
                institution_id=exam.institution_id,
                class_grade_id=exam.academic_class_id,
                status=EnrollmentStatus.ACTIVE,
            )
            .select_related("student")
            .order_by("roll_number", "student__name")
        )
        existing = {mark.enrollment_id: mark for mark in ExamMark.all_objects.filter(exam=exam)}
        rows = []
        for enrollment in enrollments:
            mark = existing.get(enrollment.id)
            rows.append(
                {
                    "enrollment_id": enrollment.id,
                    "student_id": enrollment.student_id,
                    "student_name": enrollment.student.name,
                    "roll_number": enrollment.roll_number,
                    "entry_status": mark.entry_status if mark else ExamMarkEntryStatus.NOT_ENTERED,
                    "marks_obtained": mark.marks_obtained if mark else None,
                    "percentage": mark.percentage if mark else None,
                }
            )
        return rows

    @classmethod
    @transaction.atomic
    def save_marks(
        cls,
        exam: Exam,
        *,
        records: list[dict],
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> dict:
        if actor_membership.role not in EXAM_ROLES:
            raise PermissionDenied("This role cannot enter marks.")
        cls._ensure_teacher_scope(exam, actor_user, actor_membership)
        if exam.status not in (ExamStatus.DRAFT, ExamStatus.REJECTED):
            raise ValidationError(
                {"status": _("Marks can only be edited in draft or rejected exams.")}
            )
        if not records:
            raise ValidationError({"records": _("At least one mark record is required.")})

        seen: set[str] = set()
        normalized = []
        for row in records:
            enrollment_id = str(row.get("enrollment_id", ""))
            if enrollment_id in seen:
                raise ValidationError({"records": _("Duplicate enrollment in marks submission.")})
            seen.add(enrollment_id)
            entry_status = row.get("entry_status")
            if entry_status not in ExamMarkEntryStatus.values:
                raise ValidationError({"records": _("Unsupported mark entry status.")})
            marks_value = row.get("marks_obtained")
            if entry_status == ExamMarkEntryStatus.ENTERED:
                if marks_value is None:
                    raise ValidationError({"records": _("Entered marks require a value.")})
                marks_value = Decimal(str(marks_value))
                if marks_value < 0:
                    raise ValidationError({"records": _("Marks cannot be negative.")})
                if exam.maximum_marks is not None and marks_value > exam.maximum_marks:
                    raise ValidationError({"records": _("Marks cannot exceed maximum marks.")})
                percentage = (
                    cls._percentage(marks_value, exam.maximum_marks)
                    if exam.maximum_marks is not None
                    else None
                )
            else:
                marks_value = None
                percentage = None
            enrollment = Enrollment.all_objects.filter(
                institution_id=exam.institution_id,
                id=enrollment_id,
                class_grade_id=exam.academic_class_id,
            ).first()
            if enrollment is None:
                raise ValidationError(
                    {"records": _("Enrollment does not belong to this exam class.")}
                )
            normalized.append((enrollment, entry_status, marks_value, percentage))

        existing = {
            mark.enrollment_id: mark
            for mark in ExamMark.all_objects.select_for_update().filter(
                exam=exam,
                enrollment_id__in=[item[0].id for item in normalized],
            )
        }
        created = updated = 0
        for enrollment, entry_status, marks_value, percentage in normalized:
            mark = existing.get(enrollment.id)
            if mark is None:
                mark = ExamMark.all_objects.create(
                    institution_id=exam.institution_id,
                    exam=exam,
                    enrollment=enrollment,
                    marks_obtained=marks_value,
                    percentage=percentage,
                    entry_status=entry_status,
                    entered_by_membership=actor_membership,
                )
                created += 1
            else:
                mark.marks_obtained = marks_value
                mark.percentage = percentage
                mark.entry_status = entry_status
                mark.entered_by_membership = actor_membership
                mark.save(
                    update_fields=[
                        "marks_obtained",
                        "percentage",
                        "entry_status",
                        "entered_by_membership",
                        "updated_at",
                    ]
                )
                updated += 1

        if exam.status == ExamStatus.REJECTED:
            exam.status = ExamStatus.DRAFT
            exam.save(update_fields=["status", "updated_at"])

        record_audit_event(
            action_code="exam.marks_saved",
            entity_type="exam",
            entity_id=str(exam.id),
            institution_id=exam.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={"created": created, "updated": updated},
        )
        return {"created": created, "updated": updated}

    @classmethod
    @transaction.atomic
    def submit_exam(
        cls,
        exam: Exam,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> Exam:
        if actor_membership.role not in EXAM_ROLES:
            raise PermissionDenied("This role cannot submit results.")
        cls._ensure_teacher_scope(exam, actor_user, actor_membership)
        if not exam.exam_type.requires_head_teacher_approval:
            raise ValidationError(
                {
                    "status": _(
                        "This exam type allows direct publication; no approval submission is required."
                    )
                }
            )
        if exam.status not in (ExamStatus.DRAFT, ExamStatus.REJECTED):
            raise ValidationError({"status": _("Only draft or rejected exams can be submitted.")})
        cls._complete_active_marks(exam)
        exam.status = ExamStatus.SUBMITTED
        exam.save(update_fields=["status", "updated_at"])
        record_audit_event(
            action_code="exam.submitted",
            entity_type="exam",
            entity_id=str(exam.id),
            institution_id=exam.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
        )
        return exam

    @classmethod
    @transaction.atomic
    def decide_exam(
        cls,
        exam: Exam,
        *,
        decision: str,
        comment: str,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> Exam:
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can approve or reject results.")
        if exam.status != ExamStatus.SUBMITTED:
            raise ValidationError(
                {"status": _("Only submitted exams can be approved or rejected.")}
            )
        if decision not in ("APPROVED", "REJECTED"):
            raise ValidationError({"decision": _("Unsupported approval decision.")})
        if decision == "REJECTED" and not (comment or "").strip():
            raise ValidationError({"comment": _("A rejection comment is required.")})

        ExamApproval.all_objects.create(
            institution_id=exam.institution_id,
            exam=exam,
            decision=decision,
            decided_by_membership=actor_membership,
            comment=(comment or "").strip(),
        )
        exam.status = ExamStatus.APPROVED if decision == "APPROVED" else ExamStatus.REJECTED
        exam.save(update_fields=["status", "updated_at"])
        record_audit_event(
            action_code="exam.approved" if decision == "APPROVED" else "exam.rejected",
            entity_type="exam",
            entity_id=str(exam.id),
            institution_id=exam.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={"decision": decision, "comment": comment},
        )
        return exam

    @classmethod
    @transaction.atomic
    def publish_exam(
        cls,
        exam: Exam,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> tuple[Exam, bool]:
        if actor_membership.role not in EXAM_ROLES:
            raise PermissionDenied("This role cannot publish results.")
        cls._ensure_teacher_scope(exam, actor_user, actor_membership)
        if exam.status == ExamStatus.PUBLISHED:
            return exam, False
        if exam.exam_type.requires_head_teacher_approval:
            if exam.status != ExamStatus.APPROVED:
                raise ValidationError(
                    {"status": _("Head Teacher approval is required before publication.")}
                )
        elif exam.status != ExamStatus.DRAFT:
            raise ValidationError({"status": _("Only draft exams can be published directly.")})

        cls._complete_active_marks(exam)
        exam.status = ExamStatus.PUBLISHED
        exam.published_at = timezone.now()
        exam.save(update_fields=["status", "published_at", "updated_at"])
        record_audit_event(
            action_code="result.published",
            entity_type="exam",
            entity_id=str(exam.id),
            institution_id=exam.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "exam_id": str(exam.id),
                "class_id": str(exam.academic_class_id),
                "subject_id": str(exam.subject_id),
                "published_at": exam.published_at.isoformat(),
            },
        )
        publish_outbox_event(
            institution_id=exam.institution_id,
            event_type="result.published",
            payload={"exam_id": str(exam.id)},
            idempotency_key=f"result.published:{exam.id}",
        )
        return exam, True

    @classmethod
    def results(cls, exam: Exam, *, user: User, membership: InstitutionMembership) -> dict:
        if membership.role == UserRole.STUDENT:
            if exam.status != ExamStatus.PUBLISHED:
                raise PermissionDenied("Results are not published yet.")
            marks = ExamMark.all_objects.filter(exam=exam, enrollment__student=user)
        else:
            if membership.role not in EXAM_ROLES and membership.role not in LEADERSHIP_ROLES:
                raise PermissionDenied("This role cannot view results.")
            marks = ExamMark.all_objects.filter(exam=exam)
        rows = [
            {
                "enrollment_id": mark.enrollment_id,
                "student_id": mark.enrollment.student_id,
                "student_name": mark.enrollment.student.name,
                "marks_obtained": mark.marks_obtained,
                "maximum_marks": exam.maximum_marks,
                "percentage": mark.percentage,
                "entry_status": mark.entry_status,
            }
            for mark in marks.select_related("enrollment__student")
        ]
        return {
            "exam_id": exam.id,
            "title": exam.title,
            "status": exam.status,
            "published_at": exam.published_at,
            "maximum_marks": exam.maximum_marks,
            "results": rows,
        }

    @classmethod
    def student_results(cls, institution: Institution, student_user: User) -> list[dict]:
        marks = (
            ExamMark.all_objects.filter(
                institution=institution,
                enrollment__student=student_user,
                exam__status=ExamStatus.PUBLISHED,
            )
            .select_related("exam", "enrollment__class_grade", "enrollment__student")
            .order_by("-exam__published_at")
        )
        return [
            {
                "exam_id": str(mark.exam_id),
                "title": mark.exam.title,
                "class_name": mark.enrollment.class_grade.name,
                "published_at": mark.exam.published_at,
                "marks_obtained": mark.marks_obtained,
                "maximum_marks": mark.exam.maximum_marks,
                "percentage": mark.percentage,
                "entry_status": mark.entry_status,
            }
            for mark in marks
        ]
