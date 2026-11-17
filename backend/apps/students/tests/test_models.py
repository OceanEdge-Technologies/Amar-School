"""Unit tests for StudentProfile model (OCE-38 / M5.2)."""

from datetime import date, timedelta

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import Enrollment
from apps.institutions.context import tenant_context
from apps.students.constants import BloodGroup, Gender, StudentStatus
from apps.students.models import StudentProfile
from apps.users.models import GuardianRelationship, InstitutionMembership, StudentGuardian


@pytest.mark.django_db
class TestStudentProfileModel:
    """Tests for StudentProfile model constraints, validations, and lifecycle."""

    def test_create_student_profile_success(self, institution_school, student_user_1):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=student_user_1, institution=institution_school
            )
            profile = StudentProfile.objects.create(
                institution=institution_school,
                user=student_user_1,
                membership=mem,
                student_id="STU-101",
                admission_number="ADM-101",
                name_en="Tanvir Hasan",
                name_bn="তানভীর হাসান",
                gender=Gender.MALE,
                blood_group=BloodGroup.B_POSITIVE,
                date_of_birth=date(2010, 5, 15),
            )
            assert profile.id is not None
            assert profile.student_id == "STU-101"
            assert profile.is_archived is False
            assert profile.status == StudentStatus.ACTIVE
            assert str(profile) == "STU-101 - তানভীর হাসান (Tanvir Hasan)"

    def test_unique_institution_student_id_same_tenant(
        self, institution_school, student_profile_1, student_user_2
    ):
        with tenant_context(institution_school.id):
            mem2 = InstitutionMembership.all_objects.get(
                user=student_user_2, institution=institution_school
            )
            with pytest.raises(IntegrityError):
                StudentProfile.objects.create(
                    institution=institution_school,
                    user=student_user_2,
                    membership=mem2,
                    student_id=student_profile_1.student_id,  # Duplicate in same institution
                )

    def test_same_student_id_allowed_across_different_tenants(
        self, institution_school, institution_other, student_profile_1, student_user_other
    ):
        with tenant_context(institution_other.id):
            mem_other = InstitutionMembership.all_objects.get(
                user=student_user_other, institution=institution_other
            )
            other_profile = StudentProfile.objects.create(
                institution=institution_other,
                user=student_user_other,
                membership=mem_other,
                student_id=student_profile_1.student_id,  # Same student_id across different institution
            )
            assert other_profile.id is not None
            assert other_profile.student_id == student_profile_1.student_id
            assert other_profile.institution_id != student_profile_1.institution_id

    def test_unique_institution_user(self, institution_school, student_profile_1):
        with tenant_context(institution_school.id):
            with pytest.raises(IntegrityError):
                StudentProfile.objects.create(
                    institution=institution_school,
                    user=student_profile_1.user,
                    membership=student_profile_1.membership,
                    student_id="DIFFERENT-ID",
                )

    def test_unique_admission_number_same_tenant(
        self, institution_school, student_profile_1, student_user_2
    ):
        with tenant_context(institution_school.id):
            mem2 = InstitutionMembership.all_objects.get(
                user=student_user_2, institution=institution_school
            )
            with pytest.raises(IntegrityError):
                StudentProfile.objects.create(
                    institution=institution_school,
                    user=student_user_2,
                    membership=mem2,
                    student_id="STU-DIFF",
                    admission_number=student_profile_1.admission_number,  # duplicate non-blank
                )

    def test_multiple_blank_admission_numbers_allowed(
        self, institution_school, student_user_1, student_user_2
    ):
        with tenant_context(institution_school.id):
            mem1 = InstitutionMembership.all_objects.get(
                user=student_user_1, institution=institution_school
            )
            mem2 = InstitutionMembership.all_objects.get(
                user=student_user_2, institution=institution_school
            )
            p1 = StudentProfile.objects.create(
                institution=institution_school,
                user=student_user_1,
                membership=mem1,
                student_id="STU-BLANK-1",
                admission_number="",
            )
            p2 = StudentProfile.objects.create(
                institution=institution_school,
                user=student_user_2,
                membership=mem2,
                student_id="STU-BLANK-2",
                admission_number="",
            )
            assert p1.id != p2.id

    def test_clean_validation_future_date_of_birth(self, institution_school, student_user_1):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=student_user_1, institution=institution_school
            )
            future_dob = date.today() + timedelta(days=10)
            profile = StudentProfile(
                institution=institution_school,
                user=student_user_1,
                membership=mem,
                student_id="STU-FUT",
                date_of_birth=future_dob,
            )
            with pytest.raises(ValidationError) as exc:
                profile.clean()
            assert "date_of_birth" in exc.value.message_dict

    def test_clean_validation_user_cross_tenant_mismatch(
        self, institution_school, institution_other, student_user_other
    ):
        # student_user_other has membership in institution_other, not institution_school
        with tenant_context(institution_school.id):
            profile = StudentProfile(
                institution=institution_school,
                user=student_user_other,
                student_id="STU-MISMATCH",
            )
            with pytest.raises(ValidationError) as exc:
                profile.clean()
            assert "user" in exc.value.message_dict

    def test_clean_validation_membership_role_must_be_student(self, institution_school, teacher):
        # Teacher user is not a student
        with tenant_context(institution_school.id):
            profile = StudentProfile(
                institution=institution_school,
                user=teacher,
                student_id="STU-TEACH",
            )
            with pytest.raises(ValidationError) as exc:
                profile.clean()
            assert "membership" in exc.value.message_dict

    def test_archive_preserves_historical_enrollments(
        self, institution_school, student_profile_1, academic_year_2026, class_grade_9
    ):
        with tenant_context(institution_school.id):
            # Create an enrollment record for student_profile_1
            enrollment = Enrollment.objects.create(
                institution=institution_school,
                academic_year=academic_year_2026,
                class_grade=class_grade_9,
                student=student_profile_1.user,
                roll_number="01",
                start_date=date(2026, 1, 1),
                status=EnrollmentStatus.ACTIVE,
            )

            # Archive the student
            student_profile_1.archive(reason="Transferred to another school")
            student_profile_1.refresh_from_db()

            assert student_profile_1.is_archived is True
            assert student_profile_1.status == StudentStatus.ARCHIVED
            assert student_profile_1.archived_reason == "Transferred to another school"
            assert student_profile_1.archived_at is not None

            # Verify historical enrollment is strictly preserved
            enrollment.refresh_from_db()
            assert enrollment.status == EnrollmentStatus.ACTIVE
            assert student_profile_1.enrollments.count() == 1
            assert student_profile_1.enrollments.first().id == enrollment.id

    def test_active_enrollment_and_guardians_properties(
        self,
        institution_school,
        student_profile_1,
        academic_year_2026,
        class_grade_9,
        guardian_record,
    ):
        with tenant_context(institution_school.id):
            # Active enrollment
            enrollment = Enrollment.objects.create(
                institution=institution_school,
                academic_year=academic_year_2026,
                class_grade=class_grade_9,
                student=student_profile_1.user,
                roll_number="01",
                start_date=date(2026, 1, 1),
                status=EnrollmentStatus.ACTIVE,
            )
            assert student_profile_1.active_enrollment.id == enrollment.id

            # Guardian link
            link = StudentGuardian.objects.create(
                institution=institution_school,
                student=student_profile_1.user,
                guardian=guardian_record,
                relationship=GuardianRelationship.FATHER,
                is_primary=True,
                can_receive_sms=True,
            )
            assert student_profile_1.guardian_links.count() == 1
            assert student_profile_1.guardian_links.first().id == link.id
