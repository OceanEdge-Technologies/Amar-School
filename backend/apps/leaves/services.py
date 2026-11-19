"""Leave request and approval services (OCE-46 / M5.10)."""

from __future__ import annotations

from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q, QuerySet
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.students.models import StudentProfile
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole

from .models import (
    LeaveApplicantType,
    LeaveApplication,
    LeaveDecision,
    LeaveDecisionType,
    LeaveRecipient,
    LeaveStatus,
)

TEACHING_ROLES = (UserRole.TEACHER, UserRole.HEAD_TEACHER)
LEADERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)


def _leave_payload(leave: LeaveApplication) -> dict[str, Any]:
    return {
        "applicant_type": leave.applicant_type,
        "start_date": leave.start_date.isoformat(),
        "end_date": leave.end_date.isoformat(),
        "status": leave.status,
        "reason": leave.reason,
    }


class LeaveService:
    @classmethod
    def _overlapping(cls, queryset: QuerySet, start_date, end_date) -> QuerySet:
        return queryset.filter(
            start_date__lte=end_date,
            end_date__gte=start_date,
            status__in=[LeaveStatus.PENDING, LeaveStatus.APPROVED],
        )

    @classmethod
    @transaction.atomic
    def submit_for_student(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        start_date,
        end_date,
        reason: str,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> LeaveApplication:
        if actor_membership.role != UserRole.STUDENT:
            raise PermissionDenied("Only students can submit student leave.")
        student = StudentProfile.all_objects.filter(
            institution=institution, user=actor_user
        ).first()
        if student is None:
            raise ValidationError({"student": _("Student profile not found.")})
        cls._validate_dates_and_reason(start_date, end_date, reason)
        if cls._overlapping(
            LeaveApplication.all_objects.filter(institution=institution, student_profile=student),
            start_date,
            end_date,
        ).exists():
            raise ValidationError({"dates": _("An overlapping leave request already exists.")})

        leave = LeaveApplication(
            institution=institution,
            applicant_membership=actor_membership,
            applicant_type=LeaveApplicantType.STUDENT,
            student_profile=student,
            start_date=start_date,
            end_date=end_date,
            reason=reason.strip(),
            status=LeaveStatus.PENDING,
            submitted_at=timezone.now(),
        )
        leave.full_clean()
        leave.save()

        # Interim routing (D72): every active teacher in the institution until
        # OCE-57 provides class-teacher assignments.
        recipients = InstitutionMembership.all_objects.filter(
            institution=institution,
            role__in=TEACHING_ROLES,
            status=MembershipStatus.ACTIVE,
        )
        for membership in recipients:
            LeaveRecipient.all_objects.create(
                institution=institution,
                leave_application=leave,
                teacher_membership=membership,
            )

        record_audit_event(
            action_code="leave.submitted",
            entity_type="leave_application",
            entity_id=str(leave.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_leave_payload(leave),
        )
        return leave

    @classmethod
    @transaction.atomic
    def submit_for_teacher(
        cls,
        *,
        institution: Institution,
        actor_user: User,
        actor_membership: InstitutionMembership,
        start_date,
        end_date,
        reason: str,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> LeaveApplication:
        if actor_membership.role != UserRole.TEACHER:
            raise PermissionDenied("Only teachers can submit teacher leave.")
        cls._validate_dates_and_reason(start_date, end_date, reason)
        if cls._overlapping(
            LeaveApplication.all_objects.filter(
                institution=institution, applicant_membership=actor_membership
            ),
            start_date,
            end_date,
        ).exists():
            raise ValidationError({"dates": _("An overlapping leave request already exists.")})

        leave = LeaveApplication(
            institution=institution,
            applicant_membership=actor_membership,
            applicant_type=LeaveApplicantType.TEACHER,
            start_date=start_date,
            end_date=end_date,
            reason=reason.strip(),
            status=LeaveStatus.PENDING,
            submitted_at=timezone.now(),
        )
        leave.full_clean()
        leave.save()
        record_audit_event(
            action_code="leave.submitted",
            entity_type="leave_application",
            entity_id=str(leave.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data=_leave_payload(leave),
        )
        return leave

    @classmethod
    def _validate_dates_and_reason(cls, start_date, end_date, reason: str) -> None:
        if end_date < start_date:
            raise ValidationError({"end_date": _("End date cannot be before start date.")})
        if not (reason or "").strip():
            raise ValidationError({"reason": _("A reason is required.")})

    @classmethod
    @transaction.atomic
    def decide(
        cls,
        leave: LeaveApplication,
        *,
        decision: str,
        comment: str,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> LeaveApplication:
        if decision not in LeaveDecisionType.values:
            raise ValidationError({"decision": _("Unsupported leave decision.")})
        previous = (
            LeaveDecision.all_objects.filter(leave_application=leave)
            .order_by("-created_at")
            .first()
        )
        is_override = False

        if leave.applicant_type == LeaveApplicantType.STUDENT:
            is_recipient = LeaveRecipient.all_objects.filter(
                leave_application=leave, teacher_membership=actor_membership
            ).exists()
            if leave.status == LeaveStatus.PENDING:
                if not (is_recipient or actor_membership.role in LEADERSHIP_ROLES):
                    raise PermissionDenied("You are not a designated approver for this leave.")
            elif leave.status in (LeaveStatus.APPROVED, LeaveStatus.REJECTED):
                if actor_membership.role not in LEADERSHIP_ROLES:
                    raise PermissionDenied("Only Head Teacher or Coaching Director can override.")
                is_override = True
            else:
                raise ValidationError({"status": _("This leave request cannot be decided.")})
        else:
            if actor_membership.role not in LEADERSHIP_ROLES:
                raise PermissionDenied(
                    "Only Head Teacher or Coaching Director can decide teacher leave."
                )
            if leave.applicant_membership.user_id == actor_user.id:
                raise PermissionDenied("You cannot decide your own leave request.")
            if leave.status not in (
                LeaveStatus.PENDING,
                LeaveStatus.APPROVED,
                LeaveStatus.REJECTED,
            ):
                raise ValidationError({"status": _("This leave request cannot be decided.")})
            is_override = leave.status != LeaveStatus.PENDING

        LeaveDecision.all_objects.create(
            institution_id=leave.institution_id,
            leave_application=leave,
            decision=decision,
            decided_by_membership=actor_membership,
            comment=(comment or "").strip(),
            is_override=is_override,
            supersedes_decision=previous,
        )
        leave.status = (
            LeaveStatus.APPROVED if decision == LeaveDecisionType.APPROVED else LeaveStatus.REJECTED
        )
        leave.decided_at = timezone.now()
        leave.save(update_fields=["status", "decided_at", "updated_at"])

        record_audit_event(
            action_code=(
                "leave.approved" if decision == LeaveDecisionType.APPROVED else "leave.rejected"
            ),
            entity_type="leave_application",
            entity_id=str(leave.id),
            institution_id=leave.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "decision": decision,
                "comment": comment,
                "is_override": is_override,
                "supersedes_decision_id": str(previous.id) if previous else None,
            },
        )
        return leave

    @classmethod
    @transaction.atomic
    def withdraw(
        cls,
        leave: LeaveApplication,
        *,
        actor_user: User,
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ) -> LeaveApplication:
        if leave.applicant_membership.user_id != actor_user.id:
            raise PermissionDenied("Only the applicant can withdraw this request.")
        if leave.status != LeaveStatus.PENDING:
            raise ValidationError({"status": _("Only pending leave can be withdrawn.")})
        leave.status = LeaveStatus.WITHDRAWN
        leave.save(update_fields=["status", "updated_at"])
        record_audit_event(
            action_code="leave.withdrawn",
            entity_type="leave_application",
            entity_id=str(leave.id),
            institution_id=leave.institution_id,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
        )
        return leave

    @classmethod
    def scoped_queryset(
        cls,
        institution: Institution,
        user: User,
        membership: InstitutionMembership,
    ) -> QuerySet[LeaveApplication]:
        queryset = LeaveApplication.all_objects.filter(institution=institution).select_related(
            "applicant_membership__user", "student_profile"
        )
        if membership.role == UserRole.STUDENT:
            return queryset.filter(applicant_membership__user=user)
        if membership.role == UserRole.TEACHER:
            return queryset.filter(
                Q(applicant_membership__user=user) | Q(recipients__teacher_membership=membership)
            ).distinct()
        if membership.role in LEADERSHIP_ROLES:
            return queryset
        return queryset.none()
