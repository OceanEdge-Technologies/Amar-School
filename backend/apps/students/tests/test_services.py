"""Unit tests for StudentService (OCE-38 / M5.2)."""

from datetime import date
from unittest.mock import patch

import pytest
from django.core.exceptions import ValidationError

from apps.institutions.context import tenant_context
from apps.students.constants import BloodGroup, Gender, StudentStatus
from apps.students.services import StudentService
from apps.users.models import (
    GuardianRelationship,
    InstitutionMembership,
    UserRole,
)


@pytest.mark.django_db
class TestStudentService:
    """Tests for StudentService operations, business invariants, and audit events."""

    @patch("apps.students.services.record_audit_event")
    def test_create_student_with_personal_phone(self, mock_audit, institution_school, head_teacher):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            profile = StudentService.create_student(
                institution=institution_school,
                student_id="STU-001",
                admission_number="ADM-001",
                name_en="Rahim Uddin",
                name_bn="রহিম উদ্দিন",
                phone_number="+8801811223344",
                date_of_birth=date(2011, 4, 10),
                gender=Gender.MALE,
                blood_group=BloodGroup.O_POSITIVE,
                actor_user=head_teacher,
                actor_membership=mem,
                request_id="req-test-1",
            )

            assert profile.id is not None
            assert profile.student_id == "STU-001"
            assert profile.user.phone_number == "+8801811223344"
            assert profile.membership.role == UserRole.STUDENT

            # Verify audit event
            mock_audit.assert_called_once()
            call_kwargs = mock_audit.call_args.kwargs
            assert call_kwargs["action_code"] == "student.create"
            assert call_kwargs["entity_type"] == "student_profile"
            assert call_kwargs["entity_id"] == str(profile.id)
            assert call_kwargs["request_id"] == "req-test-1"

    @patch("apps.students.services.record_audit_event")
    def test_create_student_without_phone_generates_synthetic_identity(
        self, mock_audit, institution_school, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            profile = StudentService.create_student(
                institution=institution_school,
                student_id="STU-SYNTH-1",
                name_en="Nusrat Jahan",
                phone_number="",  # No personal phone
                actor_user=head_teacher,
                actor_membership=mem,
            )

            assert profile.id is not None
            assert profile.user.phone_number.startswith("+88019")
            assert profile.membership.role == UserRole.STUDENT

    def test_create_student_duplicate_student_id_fails(
        self, institution_school, student_profile_1, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            with pytest.raises(ValidationError) as exc:
                StudentService.create_student(
                    institution=institution_school,
                    student_id=student_profile_1.student_id,
                    phone_number="+8801799887766",
                    actor_user=head_teacher,
                    actor_membership=mem,
                )
            assert "student_id" in exc.value.message_dict

    def test_create_student_duplicate_admission_number_fails(
        self, institution_school, student_profile_1, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            with pytest.raises(ValidationError) as exc:
                StudentService.create_student(
                    institution=institution_school,
                    student_id="STU-DIFFERENT",
                    admission_number=student_profile_1.admission_number,
                    phone_number="+8801799887755",
                    actor_user=head_teacher,
                    actor_membership=mem,
                )
            assert "admission_number" in exc.value.message_dict

    def test_create_student_duplicate_phone_fails(
        self, institution_school, student_user_1, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            with pytest.raises(ValidationError) as exc:
                StudentService.create_student(
                    institution=institution_school,
                    student_id="STU-DUP-PHONE",
                    name_en="Duplicate Phone Student",
                    phone_number=student_user_1.phone_number,
                    actor_user=head_teacher,
                    actor_membership=mem,
                )
            assert "phone_number" in exc.value.message_dict

    def test_create_student_with_enrollment_and_guardian(
        self, institution_school, class_grade_9, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            profile = StudentService.create_student(
                institution=institution_school,
                student_id="STU-ENR-01",
                name_en="Ayesha Siddiqua",
                phone_number="+8801712345678",
                class_grade_id=str(class_grade_9.id),
                roll_number="05",
                guardian_name="Kamal Hossain",
                guardian_phone="+8801712345670",
                guardian_relationship=GuardianRelationship.FATHER,
                actor_user=head_teacher,
                actor_membership=mem,
            )

            # Check enrollment created
            assert profile.active_enrollment is not None
            assert profile.active_enrollment.class_grade_id == class_grade_9.id
            assert profile.active_enrollment.roll_number == "05"

            # Check guardian link created
            assert profile.guardian_links.count() == 1
            guardian_link = profile.guardian_links.first()
            assert guardian_link.guardian.name == "Kamal Hossain"
            assert guardian_link.guardian.phone_number == "+8801712345670"
            assert guardian_link.relationship == GuardianRelationship.FATHER

    @patch("apps.students.services.record_audit_event")
    def test_update_student_success(
        self, mock_audit, institution_school, student_profile_1, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            updated = StudentService.update_student(
                student_profile_1,
                name_en="Tanvir Hasan Updated",
                address="Uttara, Dhaka",
                actor_user=head_teacher,
                actor_membership=mem,
                request_id="req-update-1",
            )

            assert updated.name_en == "Tanvir Hasan Updated"
            assert updated.address == "Uttara, Dhaka"

            # Check audit event
            mock_audit.assert_called_once()
            call_kwargs = mock_audit.call_args.kwargs
            assert call_kwargs["action_code"] == "student.update"
            assert call_kwargs["request_id"] == "req-update-1"
            assert call_kwargs["before_data"]["name_en"] == "Tanvir Hasan"
            assert call_kwargs["after_data"]["name_en"] == "Tanvir Hasan Updated"

    def test_update_student_duplicate_student_id_fails(
        self, institution_school, student_profile_1, student_profile_2, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            with pytest.raises(ValidationError) as exc:
                StudentService.update_student(
                    student_profile_2,
                    student_id=student_profile_1.student_id,  # Conflict with student 1
                    actor_user=head_teacher,
                    actor_membership=mem,
                )
            assert "student_id" in exc.value.message_dict

    @patch("apps.students.services.record_audit_event")
    def test_archive_student_service(
        self, mock_audit, institution_school, student_profile_1, head_teacher
    ):
        with tenant_context(institution_school.id):
            mem = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            archived = StudentService.archive_student(
                student_profile_1,
                reason="Graduated and left institution",
                actor_user=head_teacher,
                actor_membership=mem,
                request_id="req-archive-1",
            )

            assert archived.is_archived is True
            assert archived.status == StudentStatus.ARCHIVED
            assert archived.archived_reason == "Graduated and left institution"

            # Check audit event
            mock_audit.assert_called_once()
            call_kwargs = mock_audit.call_args.kwargs
            assert call_kwargs["action_code"] == "student.archive"
            assert call_kwargs["after_data"]["is_archived"] is True
            assert call_kwargs["after_data"]["archived_reason"] == "Graduated and left institution"
