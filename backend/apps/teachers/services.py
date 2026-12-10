"""Domain services for Teacher Profiles and Teacher-Subject Assignments (OCE-39 / M5.3).

Derived from:
- D49 (profile lifecycle and identity linkage)
- D50 (server-side permission scope)
- D52 (audit event catalogue)
- D53 (subject/assignment tenant consistency rules)
"""

from __future__ import annotations

from typing import Any

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.academic.models import Subject
from apps.common.audit.services import record_audit_event
from apps.common.exceptions import ConflictError
from apps.institutions.models import Institution
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)
from apps.users.permissions import ALLOWED_INSTITUTION_ROLES
from apps.users.validators import normalize_phone_number

from .models import TeacherProfile, TeacherSubjectAssignment

TEACHING_ROLES = (UserRole.TEACHER, UserRole.HEAD_TEACHER)
TEACHER_LEADERSHIP_ROLES = (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)


class TeacherService:
    """Teacher profile creation, updates, lifecycle transitions and assignments."""

    @classmethod
    @transaction.atomic
    def create_teacher(
        cls,
        *,
        institution: Institution,
        name_bn: str,
        name_en: str,
        phone_number: str,
        role: str = UserRole.TEACHER,
        employee_code: str = "",
        designation: str = "",
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> TeacherProfile:
        """Create or link an identity, its teaching membership, and the teacher profile."""
        clean_name_bn = (name_bn or "").strip()
        clean_name_en = (name_en or "").strip()
        if not clean_name_bn or not clean_name_en:
            raise ValidationError(
                {"name": _("Both Bangla and English names are required for a teacher profile.")}
            )

        if role not in TEACHING_ROLES:
            raise ValidationError(
                {"role": _("Teacher profiles require the TEACHER or HEAD_TEACHER role.")}
            )

        allowed_roles = ALLOWED_INSTITUTION_ROLES.get(institution.institution_type, set())
        if role not in allowed_roles:
            raise ValidationError(
                {"role": _("This role is not permitted for this institution type.")}
            )

        if role == UserRole.HEAD_TEACHER and actor_membership is not None:
            is_superuser = bool(actor_user and actor_user.is_superuser)
            if actor_membership.role not in TEACHER_LEADERSHIP_ROLES and not is_superuser:
                raise PermissionDenied(_("Only institution leadership can add a head teacher."))

        clean_employee_code = (employee_code or "").strip()
        if (
            clean_employee_code
            and TeacherProfile.all_objects.filter(
                institution=institution, employee_code=clean_employee_code
            ).exists()
        ):
            raise ConflictError(
                {
                    "employee_code": _(
                        f"Employee code '{clean_employee_code}' already exists in this institution."
                    )
                }
            )

        try:
            normalized_phone = normalize_phone_number(phone_number)
        except ValidationError as exc:
            raise ValidationError({"phone_number": exc.messages}) from exc

        if User.objects.filter(phone_number=normalized_phone).exists():
            raise ConflictError(
                {"phone_number": _("An account with this phone number already exists.")}
            )

        teacher_user = User.objects.create_user(
            phone_number=normalized_phone,
            name=clean_name_bn or clean_name_en,
            status=UserStatus.ACTIVE,
        )

        if InstitutionMembership.all_objects.filter(
            institution=institution,
            user=teacher_user,
            role__in=TEACHING_ROLES,
        ).exists():
            raise ConflictError(
                {
                    "phone_number": _(
                        "This phone already holds a teaching membership in this institution."
                    )
                }
            )

        has_active_membership = InstitutionMembership.all_objects.filter(
            user=teacher_user, status=MembershipStatus.ACTIVE
        ).exists()

        membership = InstitutionMembership.all_objects.create(
            institution=institution,
            user=teacher_user,
            role=role,
            status=MembershipStatus.ACTIVE,
            is_primary=not has_active_membership,
        )

        profile = TeacherProfile.all_objects.create(
            institution=institution,
            membership=membership,
            name_bn=clean_name_bn,
            name_en=clean_name_en,
            employee_code=clean_employee_code,
            designation=(designation or "").strip(),
        )

        record_audit_event(
            action_code="teacher.create",
            entity_type="teacher_profile",
            entity_id=str(profile.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "membership_id": membership.id,
                "user_id": teacher_user.id,
                "role": membership.role,
                "name_bn": profile.name_bn,
                "name_en": profile.name_en,
                "employee_code": profile.employee_code,
                "designation": profile.designation,
            },
        )
        return profile

    @classmethod
    @transaction.atomic
    def update_teacher(
        cls,
        profile: TeacherProfile,
        *,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
        **update_fields: Any,
    ) -> TeacherProfile:
        """Update mutable profile fields only (identity and lifecycle fields are rejected upstream)."""
        before_data = {
            "name_bn": profile.name_bn,
            "name_en": profile.name_en,
            "employee_code": profile.employee_code,
            "designation": profile.designation,
        }

        if "name_bn" in update_fields:
            value = (update_fields["name_bn"] or "").strip()
            if not value:
                raise ValidationError({"name_bn": _("Bangla name is required.")})
            profile.name_bn = value

        if "name_en" in update_fields:
            value = (update_fields["name_en"] or "").strip()
            if not value:
                raise ValidationError({"name_en": _("English name is required.")})
            profile.name_en = value

        if "employee_code" in update_fields:
            clean_code = (update_fields["employee_code"] or "").strip()
            if (
                clean_code
                and TeacherProfile.all_objects.filter(
                    institution=profile.institution, employee_code=clean_code
                )
                .exclude(id=profile.id)
                .exists()
            ):
                raise ConflictError(
                    {
                        "employee_code": _(
                            f"Employee code '{clean_code}' already exists in this institution."
                        )
                    }
                )
            profile.employee_code = clean_code

        if "designation" in update_fields:
            profile.designation = (update_fields["designation"] or "").strip()

        profile.save()

        record_audit_event(
            action_code="teacher.update",
            entity_type="teacher_profile",
            entity_id=str(profile.id),
            institution=profile.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before_data,
            after_data={
                "name_bn": profile.name_bn,
                "name_en": profile.name_en,
                "employee_code": profile.employee_code,
                "designation": profile.designation,
            },
        )
        return profile

    @classmethod
    @transaction.atomic
    def set_membership_status(
        cls,
        profile: TeacherProfile,
        *,
        active: bool,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> TeacherProfile:
        """Activate or deactivate the teaching membership without deleting any record."""
        membership = profile.membership
        before_status = membership.status
        target_status = MembershipStatus.ACTIVE if active else MembershipStatus.INACTIVE

        if before_status == target_status:
            return profile

        membership.status = target_status
        membership.save(update_fields=["status", "updated_at"])

        record_audit_event(
            action_code="teacher.reactivate" if active else "teacher.deactivate",
            entity_type="teacher_profile",
            entity_id=str(profile.id),
            institution=profile.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data={"membership_status": before_status},
            after_data={"membership_status": membership.status},
        )
        return profile

    @classmethod
    @transaction.atomic
    def assign_subject(
        cls,
        profile: TeacherProfile,
        *,
        subject_id: str,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> TeacherSubjectAssignment:
        """Assign an active subject to an active teaching membership with tenant validation."""
        membership = profile.membership
        if membership.institution_id != profile.institution_id:
            raise ValidationError(
                {"teacher": _("Teacher membership does not belong to this institution.")}
            )
        if membership.status != MembershipStatus.ACTIVE:
            raise ValidationError(
                {"teacher": _("Only active teaching memberships can receive new assignments.")}
            )

        subject = Subject.all_objects.filter(institution=profile.institution, id=subject_id).first()
        if not subject:
            raise ValidationError({"subject_id": _("Subject does not exist in this institution.")})
        if not subject.is_active:
            raise ValidationError({"subject_id": _("Inactive subjects cannot be assigned.")})

        assignment = TeacherSubjectAssignment.all_objects.filter(
            institution=profile.institution,
            teacher_membership=membership,
            subject=subject,
        ).first()

        created = False
        if assignment is None:
            assignment = TeacherSubjectAssignment.all_objects.create(
                institution=profile.institution,
                teacher_membership=membership,
                subject=subject,
                is_active=True,
            )
            created = True
        elif not assignment.is_active:
            assignment.is_active = True
            assignment.deactivated_at = None
            assignment.save(update_fields=["is_active", "deactivated_at", "updated_at"])
            created = True

        if created:
            record_audit_event(
                action_code="teacher.subject.assign",
                entity_type="teacher_subject_assignment",
                entity_id=str(assignment.id),
                institution=profile.institution,
                actor_user=actor_user,
                actor_membership=actor_membership,
                request_id=request_id,
                ip_address=ip_address,
                after_data={
                    "assignment_id": str(assignment.id),
                    "teacher_membership_id": membership.id,
                    "subject_id": str(subject.id),
                },
            )
        return assignment

    @classmethod
    @transaction.atomic
    def unassign_subject(
        cls,
        profile: TeacherProfile,
        *,
        subject_id: str,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> TeacherSubjectAssignment:
        """Soft unassign a subject, preserving the row for history and reactivation."""
        assignment = TeacherSubjectAssignment.all_objects.filter(
            institution=profile.institution,
            teacher_membership=profile.membership_id,
            subject_id=subject_id,
            is_active=True,
        ).first()
        if not assignment:
            raise ValidationError(
                {"subject_id": _("No active assignment exists for this subject.")}
            )

        assignment.is_active = False
        assignment.deactivated_at = timezone.now()
        assignment.save(update_fields=["is_active", "deactivated_at", "updated_at"])

        record_audit_event(
            action_code="teacher.subject.unassign",
            entity_type="teacher_subject_assignment",
            entity_id=str(assignment.id),
            institution=profile.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data={
                "assignment_id": str(assignment.id),
                "teacher_membership_id": profile.membership_id,
                "subject_id": str(assignment.subject_id),
            },
        )
        return assignment
