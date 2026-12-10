"""Domain services for Student Profiles and Enrollment Management (OCE-38 / M5.2).

Derived from:
- D05 Business Rules Section 4
- D04 Roles & Permissions Section 5.1 & 6.5
- DEC-05 Academic Structure & Enrollment History
- M3.7 / M5.20 Audit Event Coverage
"""

from __future__ import annotations

import datetime
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.models import (
    Guardian,
    GuardianRelationship,
    InstitutionMembership,
    MembershipStatus,
    StudentGuardian,
    User,
    UserRole,
    UserStatus,
)
from apps.users.validators import normalize_phone_number

from .constants import BloodGroup, Gender, StudentStatus
from .models import StudentProfile


def _normalize_optional_phone(value: str, field: str) -> str:
    """Normalize an optional student contact phone; blank remains blank."""
    cleaned = (value or "").strip()
    if not cleaned:
        return ""
    try:
        return normalize_phone_number(cleaned)
    except Exception as exc:
        raise ValidationError(
            {field: _("Enter a valid Bangladeshi mobile number or leave this field blank.")}
        ) from exc


class StudentService:
    """Service handling student profile creation, updates, archival, and relations."""

    @classmethod
    @transaction.atomic
    def create_student(
        cls,
        *,
        institution: Institution,
        student_id: str,
        name_bn: str = "",
        name_en: str = "",
        admission_number: str = "",
        date_of_birth: datetime.date | None = None,
        gender: str = Gender.UNSPECIFIED,
        blood_group: str = BloodGroup.UNKNOWN,
        emergency_contact: str = "",
        address: str = "",
        status: str = StudentStatus.ACTIVE,
        user: User | None = None,
        phone_number: str = "",
        contact_phone: str = "",
        class_grade_id: str | None = None,
        academic_year_id: str | None = None,
        roll_number: str = "",
        guardian_name: str = "",
        guardian_phone: str = "",
        guardian_relationship: str = GuardianRelationship.LEGAL_GUARDIAN,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> StudentProfile:
        """Create a student profile with associated membership, enrollment, and guardian links."""
        # 0. Enforce the institution's configured plan student limit (D56/D57/D62).
        from apps.subscriptions.services import SubscriptionService

        SubscriptionService.check_student_limit(institution)

        # 1. Check student_id uniqueness within institution
        clean_student_id = student_id.strip()
        if not clean_student_id:
            raise ValidationError({"student_id": _("Student ID is required.")})

        if StudentProfile.all_objects.filter(
            institution=institution, student_id=clean_student_id
        ).exists():
            raise ValidationError(
                {
                    "student_id": _(
                        f"Student ID '{clean_student_id}' already exists in this institution."
                    )
                }
            )

        # 2. Check admission_number uniqueness if provided
        clean_adm = admission_number.strip()
        if (
            clean_adm
            and StudentProfile.all_objects.filter(
                institution=institution, admission_number=clean_adm
            ).exists()
        ):
            raise ValidationError(
                {
                    "admission_number": _(
                        f"Admission number '{clean_adm}' already exists in this institution."
                    )
                }
            )

        clean_contact_phone = _normalize_optional_phone(contact_phone, "contact_phone")

        # 3. Resolve or create user account
        student_user = user
        if not student_user:
            if phone_number:
                normalized_phone = normalize_phone_number(phone_number)
                if User.objects.filter(phone_number=normalized_phone).exists():
                    raise ValidationError(
                        {"phone_number": _("An account with this phone number already exists.")}
                    )
                student_user = User.objects.create_user(
                    phone_number=normalized_phone,
                    name=name_bn or name_en or f"Student {clean_student_id}",
                    status=UserStatus.ACTIVE,
                )
            else:
                # Primary/secondary student without personal phone: generate unique internal phone identity
                # Format: +8801900000000 series with unique identifier offset
                salt = abs(hash(f"{institution.id}_{clean_student_id}")) % 10000000
                synthetic_phone = f"+88019{salt:08d}"
                # Ensure global uniqueness
                while User.objects.filter(phone_number=synthetic_phone).exists():
                    salt = (salt + 1) % 10000000
                    synthetic_phone = f"+88019{salt:08d}"

                student_user = User.objects.create_user(
                    phone_number=synthetic_phone,
                    name=name_bn or name_en or f"Student {clean_student_id}",
                    status=UserStatus.ACTIVE,
                )

        # 4. Resolve or create institution membership with STUDENT role
        membership = InstitutionMembership.all_objects.filter(
            institution=institution, user=student_user, role=UserRole.STUDENT
        ).first()

        if not membership:
            membership = InstitutionMembership.all_objects.create(
                institution=institution,
                user=student_user,
                role=UserRole.STUDENT,
                status=MembershipStatus.ACTIVE,
                is_primary=True,
            )

        # Check user does not already have a profile in this institution
        if StudentProfile.all_objects.filter(institution=institution, user=student_user).exists():
            raise ValidationError(
                {"user": _("This user already has a student profile in this institution.")}
            )

        # 5. Create StudentProfile
        profile = StudentProfile.all_objects.create(
            institution=institution,
            user=student_user,
            membership=membership,
            student_id=clean_student_id,
            admission_number=clean_adm,
            name_bn=name_bn.strip(),
            name_en=name_en.strip(),
            date_of_birth=date_of_birth,
            gender=gender,
            blood_group=blood_group,
            contact_phone=clean_contact_phone,
            emergency_contact=emergency_contact.strip(),
            address=address.strip(),
            status=status,
            is_archived=False,
        )

        # 6. Create guardian and student-guardian link if guardian info provided
        if guardian_name.strip() and guardian_phone.strip():
            norm_gphone = normalize_phone_number(guardian_phone)
            guardian = Guardian.all_objects.filter(
                institution=institution, phone_number=norm_gphone
            ).first()

            if not guardian:
                guardian = Guardian.all_objects.create(
                    institution=institution,
                    name=guardian_name.strip(),
                    phone_number=norm_gphone,
                    relationship_label=guardian_relationship,
                )

            StudentGuardian.all_objects.get_or_create(
                institution=institution,
                student=student_user,
                guardian=guardian,
                defaults={
                    "relationship": guardian_relationship
                    if guardian_relationship in GuardianRelationship.values
                    else GuardianRelationship.LEGAL_GUARDIAN,
                    "relationship_label": guardian_relationship,
                    "is_primary": True,
                    "can_receive_sms": True,
                },
            )

        # 7. Create academic enrollment if class is specified
        if class_grade_id:
            class_grade = AcademicClass.all_objects.filter(
                institution=institution, id=class_grade_id
            ).first()
            if not class_grade:
                raise ValidationError(
                    {"class_grade": _("Specified class does not exist in this institution.")}
                )

            academic_year = None
            if academic_year_id:
                academic_year = AcademicYear.all_objects.filter(
                    institution=institution, id=academic_year_id
                ).first()

            if not academic_year:
                # Default to the active academic year of the institution or class
                academic_year = (
                    class_grade.academic_year
                    or AcademicYear.all_objects.filter(
                        institution=institution, is_active=True
                    ).first()
                )

            if academic_year:
                Enrollment.all_objects.create(
                    institution=institution,
                    student=student_user,
                    academic_year=academic_year,
                    class_grade=class_grade,
                    roll_number=roll_number.strip(),
                    start_date=academic_year.start_date or timezone.now().date(),
                    status=EnrollmentStatus.ACTIVE,
                )

        # 8. Record audit event (M3.7, M5.20)
        record_audit_event(
            action_code="student.create",
            entity_type="student_profile",
            entity_id=str(profile.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={
                "student_id": profile.student_id,
                "admission_number": profile.admission_number,
                "name_bn": profile.name_bn,
                "name_en": profile.name_en,
                "status": profile.status,
                "contact_phone": profile.contact_phone,
                "user_id": student_user.id,
            },
        )

        return profile

    @classmethod
    @transaction.atomic
    def update_student(
        cls,
        profile: StudentProfile,
        *,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
        **update_fields: Any,
    ) -> StudentProfile:
        """Update student profile demographic fields with audit event emission."""
        before_data = {
            "student_id": profile.student_id,
            "admission_number": profile.admission_number,
            "name_bn": profile.name_bn,
            "name_en": profile.name_en,
            "status": profile.status,
            "contact_phone": profile.contact_phone,
            "emergency_contact": profile.emergency_contact,
        }

        # Check unique constraints if student_id or admission_number are being changed
        if "student_id" in update_fields:
            new_sid = update_fields["student_id"].strip()
            if new_sid != profile.student_id:
                if (
                    StudentProfile.all_objects.filter(
                        institution=profile.institution, student_id=new_sid
                    )
                    .exclude(id=profile.id)
                    .exists()
                ):
                    raise ValidationError(
                        {
                            "student_id": _(
                                f"Student ID '{new_sid}' already exists in this institution."
                            )
                        }
                    )
                profile.student_id = new_sid

        if "admission_number" in update_fields:
            new_adm = update_fields["admission_number"].strip()
            if new_adm and new_adm != profile.admission_number:
                if (
                    StudentProfile.all_objects.filter(
                        institution=profile.institution, admission_number=new_adm
                    )
                    .exclude(id=profile.id)
                    .exists()
                ):
                    raise ValidationError(
                        {
                            "admission_number": _(
                                f"Admission number '{new_adm}' already exists in this institution."
                            )
                        }
                    )
                profile.admission_number = new_adm

        if "contact_phone" in update_fields:
            update_fields["contact_phone"] = _normalize_optional_phone(
                update_fields["contact_phone"], "contact_phone"
            )

        allowed_fields = [
            "name_bn",
            "name_en",
            "contact_phone",
            "date_of_birth",
            "gender",
            "blood_group",
            "emergency_contact",
            "address",
            "status",
            "metadata",
        ]

        for field in allowed_fields:
            if field in update_fields:
                setattr(profile, field, update_fields[field])

        profile.clean()
        profile.save()

        # Record audit event
        record_audit_event(
            action_code="student.update",
            entity_type="student_profile",
            entity_id=str(profile.id),
            institution=profile.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data=before_data,
            after_data={
                "student_id": profile.student_id,
                "admission_number": profile.admission_number,
                "name_bn": profile.name_bn,
                "name_en": profile.name_en,
                "status": profile.status,
                "contact_phone": profile.contact_phone,
                "emergency_contact": profile.emergency_contact,
            },
        )

        return profile

    @classmethod
    @transaction.atomic
    def archive_student(
        cls,
        profile: StudentProfile,
        *,
        reason: str = "",
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> StudentProfile:
        """Archive a student profile safely preserving all historical enrollment records."""
        before_status = profile.status
        profile.archive(reason=reason)

        record_audit_event(
            action_code="student.archive",
            entity_type="student_profile",
            entity_id=str(profile.id),
            institution=profile.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            before_data={"status": before_status, "is_archived": False},
            after_data={
                "status": profile.status,
                "is_archived": True,
                "archived_reason": reason,
            },
        )

        return profile
