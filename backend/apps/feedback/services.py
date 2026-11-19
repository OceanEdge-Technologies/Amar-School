"""Feedback and observation services (OCE-53 / M5.17)."""

from __future__ import annotations

from typing import Any

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, QuerySet
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Subject
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.students.models import StudentProfile
from apps.users.models import InstitutionMembership, User, UserRole

from .models import (
    ClassQualityObservation,
    FeedbackModerationStatus,
    TeacherFeedback,
)

LEADERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)
TEACHING_ROLES = (UserRole.TEACHER, UserRole.HEAD_TEACHER)
RATING_FIELDS = ("clarity", "helpfulness", "pace", "conduct", "effectiveness")


def _feedback_payload(feedback: TeacherFeedback) -> dict[str, Any]:
    return {
        "teacher_membership_id": feedback.teacher_membership_id,
        "subject_id": str(feedback.subject_id),
        "academic_year_id": str(feedback.academic_year_id),
        "clarity": feedback.clarity,
        "helpfulness": feedback.helpfulness,
        "pace": feedback.pace,
        "conduct": feedback.conduct,
        "effectiveness": feedback.effectiveness,
        "moderation_status": feedback.moderation_status,
    }


class FeedbackService:
    @classmethod
    @transaction.atomic
    def submit_feedback(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        teacher_membership_id,
        subject_id,
        academic_year_id,
        clarity: int,
        helpfulness: int,
        pace: int,
        conduct: int,
        effectiveness: int,
        comment: str = "",
        request_id: str = "",
        ip_address: str | None = None,
    ) -> TeacherFeedback:
        if actor_membership.role != UserRole.STUDENT:
            raise PermissionDenied("Only students can submit teacher feedback.")
        student = StudentProfile.all_objects.filter(
            institution=institution, user=actor_user
        ).first()
        if student is None:
            raise ValidationError({"student": _("Student profile not found.")})
        teacher = InstitutionMembership.all_objects.filter(
            institution=institution, id=teacher_membership_id
        ).first()
        if teacher is None or teacher.role not in TEACHING_ROLES:
            raise ValidationError({"teacher_membership_id": _("Teacher not found.")})
        subject = Subject.all_objects.filter(institution=institution, id=subject_id).first()
        academic_year = AcademicYear.all_objects.filter(
            institution=institution, id=academic_year_id
        ).first()
        if subject is None:
            raise ValidationError({"subject_id": _("Subject not found.")})
        if academic_year is None:
            raise ValidationError({"academic_year_id": _("Academic year not found.")})
        if not Enrollment.all_objects.filter(
            institution=institution,
            student=actor_user,
            academic_year=academic_year,
            status=EnrollmentStatus.ACTIVE,
        ).exists():
            raise ValidationError(
                {"academic_year_id": _("You must be enrolled in this academic year.")}
            )
        ratings = [clarity, helpfulness, pace, conduct, effectiveness]
        if any(value < 1 or value > 5 for value in ratings):
            raise ValidationError({"ratings": _("Ratings must be between 1 and 5.")})

        try:
            feedback = TeacherFeedback.all_objects.create(
                institution=institution,
                student_profile=student,
                teacher_membership=teacher,
                subject=subject,
                academic_year=academic_year,
                clarity=clarity,
                helpfulness=helpfulness,
                pace=pace,
                conduct=conduct,
                effectiveness=effectiveness,
                comment=(comment or "").strip(),
                moderation_status=FeedbackModerationStatus.PENDING,
            )
        except IntegrityError as exc:
            raise ValidationError(
                {"feedback": _("Feedback already exists for this teacher/subject/year.")}
            ) from exc

        record_audit_event(
            action_code="feedback.submitted",
            entity_type="teacher_feedback",
            entity_id=str(feedback.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_feedback_payload(feedback),
        )
        return feedback

    @classmethod
    @transaction.atomic
    def moderate_feedback(
        cls,
        feedback: TeacherFeedback,
        *,
        decision: str,
        comment: str,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> TeacherFeedback:
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can moderate feedback.")
        if decision not in ("APPROVED", "REJECTED"):
            raise ValidationError({"decision": _("Unsupported moderation decision.")})
        if feedback.moderation_status != FeedbackModerationStatus.PENDING:
            raise ValidationError({"status": _("Only pending feedback can be moderated.")})
        feedback.moderation_status = decision
        feedback.moderated_by_membership = actor_membership
        feedback.moderated_at = timezone.now()
        feedback.moderation_comment = (comment or "").strip()
        feedback.save(
            update_fields=[
                "moderation_status",
                "moderated_by_membership",
                "moderated_at",
                "moderation_comment",
                "updated_at",
            ]
        )
        record_audit_event(
            action_code="feedback.moderated",
            entity_type="teacher_feedback",
            entity_id=str(feedback.id),
            institution_id=feedback.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "decision": decision,
                "comment": comment,
                "teacher_membership_id": feedback.teacher_membership_id,
            },
        )
        return feedback

    @classmethod
    def feedback_queryset(
        cls, institution: Institution, user: User, membership: InstitutionMembership
    ) -> QuerySet[TeacherFeedback]:
        queryset = TeacherFeedback.all_objects.filter(institution=institution).select_related(
            "student_profile", "teacher_membership__user", "subject", "academic_year"
        )
        if membership.role == UserRole.STUDENT:
            return queryset.filter(student_profile__user=user)
        if membership.role == UserRole.TEACHER:
            return queryset.filter(
                teacher_membership=membership,
                moderation_status=FeedbackModerationStatus.APPROVED,
            )
        if membership.role in LEADERSHIP_ROLES:
            return queryset
        return queryset.none()

    @classmethod
    def summary(
        cls,
        institution: Institution,
        *,
        teacher_membership_id=None,
        academic_year_id=None,
        membership: InstitutionMembership,
    ) -> dict:
        queryset = TeacherFeedback.all_objects.filter(
            institution=institution,
            moderation_status=FeedbackModerationStatus.APPROVED,
        )
        if membership.role == UserRole.TEACHER:
            queryset = queryset.filter(teacher_membership=membership)
        elif membership.role in LEADERSHIP_ROLES and teacher_membership_id:
            queryset = queryset.filter(teacher_membership_id=teacher_membership_id)
        elif membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("You cannot view feedback summaries.")
        if academic_year_id:
            queryset = queryset.filter(academic_year_id=academic_year_id)
        rows = queryset.values("teacher_membership_id", "teacher_membership__user__name").annotate(
            count=Count("id"),
            clarity=Avg("clarity"),
            helpfulness=Avg("helpfulness"),
            pace=Avg("pace"),
            conduct=Avg("conduct"),
            effectiveness=Avg("effectiveness"),
        )
        return {
            "count": len(rows),
            "results": [
                {
                    "teacher_membership_id": row["teacher_membership_id"],
                    "teacher_name": row["teacher_membership__user__name"],
                    "responses": row["count"],
                    "clarity": round(row["clarity"], 2),
                    "helpfulness": round(row["helpfulness"], 2),
                    "pace": round(row["pace"], 2),
                    "conduct": round(row["conduct"], 2),
                    "effectiveness": round(row["effectiveness"], 2),
                }
                for row in rows
            ],
        }

    # ------------------------------------------------------------------
    # Class-quality observations
    # ------------------------------------------------------------------

    @classmethod
    @transaction.atomic
    def create_observation(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        academic_year_id,
        class_id,
        teacher_membership_id,
        observation_date,
        observations: str,
        regularity_notes: str = "",
        punctuality_notes: str = "",
        syllabus_progress_notes: str = "",
        improvement_plan: str = "",
        request_id: str = "",
        ip_address: str | None = None,
    ) -> ClassQualityObservation:
        if actor_membership.role not in LEADERSHIP_ROLES:
            raise PermissionDenied("Only leadership can create observations.")
        academic_year = AcademicYear.all_objects.filter(
            institution=institution, id=academic_year_id
        ).first()
        academic_class = AcademicClass.all_objects.filter(
            institution=institution, id=class_id
        ).first()
        teacher = InstitutionMembership.all_objects.filter(
            institution=institution, id=teacher_membership_id
        ).first()
        if not academic_year or not academic_class or not teacher:
            raise ValidationError({"context": _("Academic year, class or teacher not found.")})
        if teacher.role not in TEACHING_ROLES:
            raise ValidationError({"teacher_membership_id": _("Teacher role is required.")})
        if not (observations or "").strip():
            raise ValidationError({"observations": _("Observation notes are required.")})
        if not (academic_year.start_date <= observation_date <= academic_year.end_date):
            raise ValidationError(
                {"observation_date": _("Observation date is outside the academic year.")}
            )

        observation = ClassQualityObservation.all_objects.create(
            institution=institution,
            academic_year=academic_year,
            academic_class=academic_class,
            teacher_membership=teacher,
            reviewer_membership=actor_membership,
            observation_date=observation_date,
            regularity_notes=(regularity_notes or "").strip(),
            punctuality_notes=(punctuality_notes or "").strip(),
            syllabus_progress_notes=(syllabus_progress_notes or "").strip(),
            observations=observations.strip(),
            improvement_plan=(improvement_plan or "").strip(),
        )
        record_audit_event(
            action_code="observation.created",
            entity_type="class_quality_observation",
            entity_id=str(observation.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "teacher_membership_id": teacher.id,
                "class_id": str(academic_class.id),
                "observation_date": observation_date.isoformat(),
            },
        )
        return observation

    @classmethod
    @transaction.atomic
    def respond_to_observation(
        cls,
        observation: ClassQualityObservation,
        *,
        response: str,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> ClassQualityObservation:
        if observation.teacher_membership_id != actor_membership.id:
            raise PermissionDenied("Only the observed teacher can respond.")
        if observation.teacher_response:
            raise ValidationError(
                {"response": _("A response already exists for this observation.")}
            )
        if not (response or "").strip():
            raise ValidationError({"response": _("A response is required.")})
        observation.teacher_response = response.strip()
        observation.responded_at = timezone.now()
        observation.save(update_fields=["teacher_response", "responded_at", "updated_at"])
        record_audit_event(
            action_code="observation.responded",
            entity_type="class_quality_observation",
            entity_id=str(observation.id),
            institution_id=observation.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
        )
        return observation

    @classmethod
    def observations_queryset(
        cls, institution: Institution, user: User, membership: InstitutionMembership
    ) -> QuerySet[ClassQualityObservation]:
        queryset = ClassQualityObservation.all_objects.filter(
            institution=institution
        ).select_related(
            "academic_year",
            "academic_class",
            "teacher_membership__user",
            "reviewer_membership__user",
        )
        if membership.role in LEADERSHIP_ROLES:
            return queryset
        if membership.role == UserRole.TEACHER:
            return queryset.filter(teacher_membership=membership)
        return queryset.none()
