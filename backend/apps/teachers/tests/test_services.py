"""Service-layer tests for TeacherService (OCE-39 / D49, D52, D53)."""

import pytest
from django.core.exceptions import PermissionDenied, ValidationError

from apps.common.audit.models import AuditEvent
from apps.common.exceptions import ConflictError
from apps.institutions.context import tenant_context
from apps.teachers.models import TeacherSubjectAssignment
from apps.teachers.services import TeacherService
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole


def _audit_events(institution, action_code: str):
    return AuditEvent.all_objects.filter(institution=institution, action_code=action_code)


@pytest.mark.django_db
class TestCreateTeacher:
    def test_creates_user_membership_profile_and_audit(self, institution_school):
        with tenant_context(institution_school.id):
            profile = TeacherService.create_teacher(
                institution=institution_school,
                name_bn="জহিরুল হক",
                name_en="Zahirul Haque",
                phone_number="01811100011",
                employee_code="EMP-100",
                designation="Assistant Teacher",
            )

        assert profile.name_en == "Zahirul Haque"
        assert profile.membership.role == UserRole.TEACHER
        assert profile.membership.status == MembershipStatus.ACTIVE
        assert profile.membership.user.phone_number == "+8801811100011"
        assert profile.membership.user.has_usable_password() is False

        events = _audit_events(institution_school, "teacher.create")
        assert events.count() == 1
        assert events.first().entity_id == str(profile.id)

    def test_links_existing_identity_without_creating_a_duplicate(
        self, institution_school, student_user
    ):
        with tenant_context(institution_school.id):
            profile = TeacherService.create_teacher(
                institution=institution_school,
                name_bn="তানভীর",
                name_en="Tanvir",
                phone_number=student_user.phone_number,
            )

        assert profile.membership.user_id == student_user.id
        assert User.objects.filter(phone_number=student_user.phone_number).count() == 1
        assert (
            InstitutionMembership.all_objects.filter(
                user=student_user, institution=institution_school
            ).count()
            == 2
        )

    def test_rejects_duplicate_teaching_membership(self, institution_school, teacher_user):
        with tenant_context(institution_school.id), pytest.raises(ConflictError) as exc:
            TeacherService.create_teacher(
                institution=institution_school,
                name_bn="আমিনা",
                name_en="Amina",
                phone_number=teacher_user.phone_number,
            )
        assert "phone_number" in exc.value.detail

    def test_rejects_duplicate_employee_code(self, institution_school, teacher_profile):
        with tenant_context(institution_school.id), pytest.raises(ConflictError) as exc:
            TeacherService.create_teacher(
                institution=institution_school,
                name_bn="নতুন",
                name_en="New Teacher",
                phone_number="01811100012",
                employee_code=teacher_profile.employee_code,
            )
        assert "employee_code" in exc.value.detail

    def test_rejects_head_teacher_role_for_profile_creation_outside_allowed_pair(
        self, institution_school
    ):
        with tenant_context(institution_school.id), pytest.raises(ValidationError):
            TeacherService.create_teacher(
                institution=institution_school,
                name_bn="ভুল",
                name_en="Wrong",
                phone_number="01811100013",
                role=UserRole.STUDENT,
            )

    def test_allows_head_teacher_membership_for_assistant_head_teacher(self, institution_school):
        with tenant_context(institution_school.id):
            profile = TeacherService.create_teacher(
                institution=institution_school,
                name_bn="সহকারী প্রধান",
                name_en="Assistant Head",
                phone_number="01811100014",
                role=UserRole.HEAD_TEACHER,
                designation="Assistant Head Teacher",
            )
        assert profile.membership.role == UserRole.HEAD_TEACHER
        assert profile.designation == "Assistant Head Teacher"

    def test_rejects_head_teacher_role_for_coaching_center(self, institution_coaching):
        with tenant_context(institution_coaching.id), pytest.raises(ValidationError) as exc:
            TeacherService.create_teacher(
                institution=institution_coaching,
                name_bn="প্রধান শিক্ষক",
                name_en="Coaching Head",
                phone_number="01811100015",
                role=UserRole.HEAD_TEACHER,
            )
        assert "role" in exc.value.message_dict

    def test_allows_school_head_teacher_role_for_head_teacher_actor(
        self, institution_school, head_membership
    ):
        with tenant_context(institution_school.id):
            profile = TeacherService.create_teacher(
                institution=institution_school,
                name_bn="নতুন প্রধান",
                name_en="New Head",
                phone_number="01811100016",
                role=UserRole.HEAD_TEACHER,
                actor_user=head_membership.user,
                actor_membership=head_membership,
            )
        assert profile.membership.role == UserRole.HEAD_TEACHER

    def test_authorized_staff_cannot_create_head_teacher(
        self, institution_school, authorized_staff
    ):
        membership = InstitutionMembership.all_objects.get(
            user=authorized_staff, institution=institution_school
        )
        with tenant_context(institution_school.id), pytest.raises(PermissionDenied):
            TeacherService.create_teacher(
                institution=institution_school,
                name_bn="প্রধান শিক্ষক",
                name_en="Staff Made Head",
                phone_number="01811100017",
                role=UserRole.HEAD_TEACHER,
                actor_user=authorized_staff,
                actor_membership=membership,
            )
        assert not InstitutionMembership.all_objects.filter(
            user__phone_number="+8801811100017", institution=institution_school
        ).exists()

    def test_authorized_staff_can_create_teacher(self, institution_school, authorized_staff):
        membership = InstitutionMembership.all_objects.get(
            user=authorized_staff, institution=institution_school
        )
        with tenant_context(institution_school.id):
            profile = TeacherService.create_teacher(
                institution=institution_school,
                name_bn="নতুন শিক্ষক",
                name_en="Staff Made Teacher",
                phone_number="01811100018",
                role=UserRole.TEACHER,
                actor_user=authorized_staff,
                actor_membership=membership,
            )
        assert profile.membership.role == UserRole.TEACHER


@pytest.mark.django_db
class TestUpdateTeacher:
    def test_updates_mutable_fields_and_audits(self, institution_school, teacher_profile):
        with tenant_context(institution_school.id):
            updated = TeacherService.update_teacher(
                teacher_profile,
                name_bn="আমিনা খাতুন",
                name_en="Amina K.",
                designation="Senior Teacher",
            )

        assert updated.name_en == "Amina K."
        assert updated.designation == "Senior Teacher"

        event = _audit_events(institution_school, "teacher.update").first()
        assert event is not None
        assert event.before_data["name_en"] == "Amina Khatun"
        assert event.after_data["name_en"] == "Amina K."

    def test_rejects_employee_code_collision(
        self, institution_school, teacher_profile, head_profile
    ):
        with tenant_context(institution_school.id), pytest.raises(ConflictError):
            TeacherService.update_teacher(teacher_profile, employee_code=head_profile.employee_code)


@pytest.mark.django_db
class TestMembershipLifecycle:
    def test_deactivate_and_reactivate_membership(self, institution_school, teacher_profile):
        with tenant_context(institution_school.id):
            TeacherService.set_membership_status(teacher_profile, active=False)
            assert teacher_profile.membership.status == MembershipStatus.INACTIVE

            TeacherService.set_membership_status(teacher_profile, active=True)
            assert teacher_profile.membership.status == MembershipStatus.ACTIVE

        assert _audit_events(institution_school, "teacher.deactivate").count() == 1
        assert _audit_events(institution_school, "teacher.reactivate").count() == 1

    def test_repeated_transition_does_not_duplicate_audit(
        self, institution_school, teacher_profile
    ):
        TeacherService.set_membership_status(teacher_profile, active=False)
        TeacherService.set_membership_status(teacher_profile, active=False)
        assert _audit_events(institution_school, "teacher.deactivate").count() == 1


@pytest.mark.django_db
class TestAssignments:
    def test_assign_subject_creates_active_assignment_and_audit(
        self, institution_school, teacher_profile, subject_math
    ):
        with tenant_context(institution_school.id):
            assignment = TeacherService.assign_subject(
                teacher_profile, subject_id=str(subject_math.id)
            )

        assert assignment.is_active is True
        assert assignment.teacher_membership_id == teacher_profile.membership_id
        assert _audit_events(institution_school, "teacher.subject.assign").count() == 1

    def test_assign_is_idempotent_and_does_not_duplicate_audit(
        self, institution_school, teacher_profile, subject_math
    ):
        TeacherService.assign_subject(teacher_profile, subject_id=str(subject_math.id))
        TeacherService.assign_subject(teacher_profile, subject_id=str(subject_math.id))
        assert _audit_events(institution_school, "teacher.subject.assign").count() == 1
        assert (
            TeacherSubjectAssignment.all_objects.filter(
                teacher_membership=teacher_profile.membership
            ).count()
            == 1
        )

    def test_reassign_after_unassign_reactivates_existing_row(
        self, institution_school, teacher_profile, subject_math
    ):
        first = TeacherService.assign_subject(teacher_profile, subject_id=str(subject_math.id))
        TeacherService.unassign_subject(teacher_profile, subject_id=str(subject_math.id))
        second = TeacherService.assign_subject(teacher_profile, subject_id=str(subject_math.id))

        assert first.id == second.id
        assert second.is_active is True
        assert second.deactivated_at is None

    def test_rejects_subject_from_another_institution(
        self, institution_school, teacher_profile, subject_other
    ):
        with pytest.raises(ValidationError) as exc:
            TeacherService.assign_subject(teacher_profile, subject_id=str(subject_other.id))
        assert "subject_id" in exc.value.message_dict

    def test_rejects_inactive_subject(self, institution_school, teacher_profile, subject_math):
        with tenant_context(institution_school.id):
            subject_math.is_active = False
            subject_math.save(update_fields=["is_active"])

        with pytest.raises(ValidationError) as exc:
            TeacherService.assign_subject(teacher_profile, subject_id=str(subject_math.id))
        assert "subject_id" in exc.value.message_dict

    def test_rejects_inactive_teaching_membership(
        self, institution_school, teacher_profile, subject_math
    ):
        with tenant_context(institution_school.id):
            membership = teacher_profile.membership
            membership.status = MembershipStatus.INACTIVE
            membership.save(update_fields=["status"])

        with pytest.raises(ValidationError):
            TeacherService.assign_subject(teacher_profile, subject_id=str(subject_math.id))

    def test_unassign_is_soft_and_audited(self, institution_school, teacher_profile, subject_math):
        TeacherService.assign_subject(teacher_profile, subject_id=str(subject_math.id))
        assignment = TeacherService.unassign_subject(
            teacher_profile, subject_id=str(subject_math.id)
        )

        assert assignment.is_active is False
        assert assignment.deactivated_at is not None
        assert TeacherSubjectAssignment.all_objects.filter(id=assignment.id).exists()
        assert _audit_events(institution_school, "teacher.subject.unassign").count() == 1

    def test_unassign_missing_assignment_raises(
        self, institution_school, teacher_profile, subject_math
    ):
        with pytest.raises(ValidationError):
            TeacherService.unassign_subject(teacher_profile, subject_id=str(subject_math.id))


@pytest.mark.django_db
class TestAuditPrivacy:
    def test_teacher_audit_never_contains_phone_numbers(self, institution_school, teacher_profile):
        TeacherService.update_teacher(teacher_profile, designation="Senior Teacher")
        payload = str(
            list(
                _audit_events(institution_school, "teacher.update").values(
                    "before_data", "after_data", "metadata"
                )
            )
        )
        assert teacher_profile.membership.user.phone_number not in payload
        assert "+880" not in payload
