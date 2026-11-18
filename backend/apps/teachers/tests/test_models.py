"""Model tests for TeacherProfile and TeacherSubjectAssignment (OCE-39 / D49, D53)."""

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError

from apps.institutions.context import tenant_context
from apps.teachers.models import TeacherProfile, TeacherSubjectAssignment
from apps.users.models import InstitutionMembership, UserRole


@pytest.mark.django_db
class TestTeacherProfileModel:
    def test_profile_links_membership_and_derives_identity_fields(
        self, teacher_profile, teacher_membership
    ):
        assert teacher_profile.membership_id == teacher_membership.id
        assert teacher_profile.role == UserRole.TEACHER
        assert teacher_profile.status == teacher_membership.status
        assert teacher_profile.membership.user_id == teacher_membership.user_id
        assert "আমিনা" in teacher_profile.display_name

    def test_rejects_student_membership_role(self, institution_school, student_user):
        student_membership = InstitutionMembership.all_objects.get(
            user=student_user, institution=institution_school, role=UserRole.STUDENT
        )
        profile = TeacherProfile(
            institution=institution_school,
            membership=student_membership,
            name_bn="ভুল",
            name_en="Wrong",
        )
        with pytest.raises(ValidationError) as exc:
            profile.clean()
        assert "membership" in exc.value.message_dict

    def test_rejects_membership_from_other_institution(self, institution_other, teacher_membership):
        profile = TeacherProfile(
            institution=institution_other,
            membership=teacher_membership,
            name_bn="ভুল",
            name_en="Wrong",
        )
        with pytest.raises(ValidationError) as exc:
            profile.clean()
        assert "membership" in exc.value.message_dict

    @pytest.mark.django_db(transaction=True)
    def test_one_profile_per_membership(
        self, institution_school, teacher_membership, teacher_profile
    ):
        with tenant_context(institution_school.id), pytest.raises(IntegrityError):
            TeacherProfile.objects.create(
                institution=institution_school,
                membership=teacher_membership,
                name_bn="দ্বিতীয়",
                name_en="Second",
            )

    @pytest.mark.django_db(transaction=True)
    def test_employee_code_unique_per_institution(
        self, institution_school, teacher_membership, head_membership, teacher_profile
    ):
        with tenant_context(institution_school.id), pytest.raises(IntegrityError):
            TeacherProfile.objects.create(
                institution=institution_school,
                membership=head_membership,
                name_bn="দ্বিতীয়",
                name_en="Second",
                employee_code=teacher_profile.employee_code,
            )

    def test_blank_employee_codes_are_allowed_for_multiple_teachers(
        self, institution_school, head_membership
    ):
        with tenant_context(institution_school.id):
            profile = TeacherProfile.objects.create(
                institution=institution_school,
                membership=head_membership,
                name_bn="রহমান",
                name_en="Rahman",
                employee_code="",
            )
        assert profile.employee_code == ""

    def test_same_employee_code_allowed_in_other_institution(
        self, institution_other, other_director
    ):
        membership = InstitutionMembership.all_objects.get(
            user=other_director, institution=institution_other
        )
        with tenant_context(institution_other.id):
            profile = TeacherProfile.objects.create(
                institution=institution_other,
                membership=membership,
                name_bn="অন্য",
                name_en="Other",
                employee_code="EMP-001",
            )
        assert profile.employee_code == "EMP-001"


@pytest.mark.django_db
class TestTeacherSubjectAssignmentModel:
    def test_assignment_links_membership_and_subject(
        self, institution_school, teacher_membership, subject_math
    ):
        with tenant_context(institution_school.id):
            assignment = TeacherSubjectAssignment.objects.create(
                institution=institution_school,
                teacher_membership=teacher_membership,
                subject=subject_math,
            )
        assert assignment.is_active is True
        assert assignment.deactivated_at is None

    @pytest.mark.django_db(transaction=True)
    def test_duplicate_assignment_rejected(
        self, institution_school, teacher_membership, subject_math
    ):
        with tenant_context(institution_school.id):
            TeacherSubjectAssignment.objects.create(
                institution=institution_school,
                teacher_membership=teacher_membership,
                subject=subject_math,
            )
        with tenant_context(institution_school.id), pytest.raises(IntegrityError):
            TeacherSubjectAssignment.objects.create(
                institution=institution_school,
                teacher_membership=teacher_membership,
                subject=subject_math,
            )

    def test_clean_rejects_cross_tenant_subject(
        self, institution_school, teacher_membership, subject_other
    ):
        assignment = TeacherSubjectAssignment(
            institution=institution_school,
            teacher_membership=teacher_membership,
            subject=subject_other,
        )
        with pytest.raises(ValidationError) as exc:
            assignment.clean()
        assert "subject" in exc.value.message_dict

    def test_clean_rejects_non_teaching_membership(
        self, institution_school, student_user, subject_math
    ):
        student_membership = InstitutionMembership.all_objects.get(
            user=student_user, institution=institution_school, role=UserRole.STUDENT
        )
        assignment = TeacherSubjectAssignment(
            institution=institution_school,
            teacher_membership=student_membership,
            subject=subject_math,
        )
        with pytest.raises(ValidationError) as exc:
            assignment.clean()
        assert "teacher_membership" in exc.value.message_dict
