"""Tests for Academic Structure domain services and promotion logic (OCE-37)."""

import datetime

import pytest
from django.core.exceptions import ValidationError

from apps.academic.constants import (
    AcademicYearStatus,
    ClassType,
    EnrollmentStatus,
    HolidayType,
)
from apps.academic.models import Enrollment
from apps.academic.services import (
    AcademicClassService,
    AcademicYearService,
    EnrollmentService,
    HolidayService,
)
from apps.common.audit.models import AuditEvent
from apps.institutions.context import tenant_context


@pytest.mark.django_db
class TestAcademicYearService:
    """Tests for AcademicYearService."""

    def test_create_and_activate_academic_year(self, institution_school, head_teacher):
        with tenant_context(institution_school.id):
            ay1 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2025 Academic Year",
                start_date=datetime.date(2025, 1, 1),
                end_date=datetime.date(2025, 12, 31),
                is_active=True,
                actor_user=head_teacher,
            )
            assert ay1.is_active is True
            assert ay1.status == AcademicYearStatus.ACTIVE

            ay2 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026 Academic Year",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=False,
                actor_user=head_teacher,
            )
            assert ay2.is_active is False
            assert ay2.status == AcademicYearStatus.PLANNED

            # Activate ay2
            AcademicYearService.activate_academic_year(ay2, actor_user=head_teacher)

            ay1.refresh_from_db()
            ay2.refresh_from_db()

            assert ay2.is_active is True
            assert ay2.status == AcademicYearStatus.ACTIVE
            assert ay1.is_active is False
            assert ay1.status == AcademicYearStatus.COMPLETED

            active_year = AcademicYearService.get_active_academic_year(institution_school)
            assert active_year.id == ay2.id

            assert (
                AuditEvent.all_objects.filter(
                    institution=institution_school, action_code="academic_year.created"
                ).count()
                == 2
            )
            assert AuditEvent.all_objects.filter(
                institution=institution_school, action_code="academic_year.activated"
            ).exists()

    def test_archive_academic_year(self, institution_school, head_teacher):
        with tenant_context(institution_school.id):
            ay = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2024 Year",
                start_date=datetime.date(2024, 1, 1),
                end_date=datetime.date(2024, 12, 31),
                is_active=True,
                actor_user=head_teacher,
            )
            AcademicYearService.archive_academic_year(ay, actor_user=head_teacher)
            ay.refresh_from_db()
            assert ay.status == AcademicYearStatus.ARCHIVED
            assert ay.is_active is False
            assert AuditEvent.all_objects.filter(
                institution=institution_school, action_code="academic_year.archived"
            ).exists()


@pytest.mark.django_db
class TestAcademicClassService:
    """Tests for AcademicClassService."""

    def test_create_class_and_archive(self, institution_school, head_teacher):
        with tenant_context(institution_school.id):
            cls = AcademicClassService.create_class(
                institution=institution_school,
                name="Class 10",
                capacity=50,
                actor_user=head_teacher,
            )
            assert cls.name == "Class 10"
            assert cls.class_type == ClassType.CLASS_GRADE
            assert cls.is_active is True

            AcademicClassService.archive_class(cls, actor_user=head_teacher)
            cls.refresh_from_db()
            assert cls.is_active is False
            assert AuditEvent.all_objects.filter(
                institution=institution_school, action_code="academic_class.created"
            ).exists()
            assert AuditEvent.all_objects.filter(
                institution=institution_school, action_code="academic_class.archived"
            ).exists()

    def test_create_coaching_batch(self, institution_coaching, coaching_director):
        with tenant_context(institution_coaching.id):
            batch = AcademicClassService.create_class(
                institution=institution_coaching,
                name="Medical Admission English",
                actor_user=coaching_director,
            )
            assert batch.class_type == ClassType.COACHING_BATCH


@pytest.mark.django_db
class TestHolidayService:
    """Tests for HolidayService."""

    def test_create_holiday_and_is_holiday_check(self, institution_school, head_teacher):
        with tenant_context(institution_school.id):
            HolidayService.create_holiday(
                institution=institution_school,
                name="Eid-ul-Fitr Vacation",
                start_date=datetime.date(2026, 4, 1),
                end_date=datetime.date(2026, 4, 7),
                holiday_type=HolidayType.RELIGIOUS,
                actor_user=head_teacher,
            )

            assert HolidayService.is_holiday(institution_school, datetime.date(2026, 4, 1)) is True
            assert HolidayService.is_holiday(institution_school, datetime.date(2026, 4, 5)) is True
            assert HolidayService.is_holiday(institution_school, datetime.date(2026, 4, 7)) is True
            assert HolidayService.is_holiday(institution_school, datetime.date(2026, 4, 8)) is False
            assert AuditEvent.all_objects.filter(
                institution=institution_school, action_code="holiday.created"
            ).exists()


@pytest.mark.django_db
class TestEnrollmentService:
    """Tests for EnrollmentService, promotion invariant, and immutable history (DEC-05)."""

    def test_enroll_student_success(self, institution_school, head_teacher, student_1):
        with tenant_context(institution_school.id):
            ay = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=True,
            )
            cls = AcademicClassService.create_class(institution=institution_school, name="Class 6")

            enr = EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_1,
                academic_year=ay,
                class_grade=cls,
                roll_number="01",
                actor_user=head_teacher,
            )
            assert enr.student == student_1
            assert enr.class_grade == cls
            assert enr.academic_year == ay
            assert enr.roll_number == "01"
            assert enr.status == EnrollmentStatus.ACTIVE
            assert AuditEvent.all_objects.filter(
                institution=institution_school, action_code="enrollment.created"
            ).exists()

    def test_enroll_student_requires_active_student_membership(
        self, institution_school, head_teacher, teacher
    ):
        with tenant_context(institution_school.id):
            ay = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
            cls = AcademicClassService.create_class(institution=institution_school, name="Class 6")

            with pytest.raises(ValidationError) as exc:
                EnrollmentService.enroll_student(
                    institution=institution_school,
                    student=teacher,  # Teacher has TEACHER role, not STUDENT
                    academic_year=ay,
                    class_grade=cls,
                )
            assert "STUDENT" in str(exc.value)

    def test_promotion_preserves_immutable_history(
        self, institution_school, head_teacher, student_1
    ):
        """CRITICAL INVARIANT (DEC-05, D06 4.7, BR-AC-012):

        Promotion NEVER overwrites the prior class or roll number. It marks the existing
        enrollment as PROMOTED and creates a brand-new Enrollment row.
        """
        with tenant_context(institution_school.id):
            ay_2025 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2025",
                start_date=datetime.date(2025, 1, 1),
                end_date=datetime.date(2025, 12, 31),
                is_active=True,
            )
            ay_2026 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=False,
            )
            class_6 = AcademicClassService.create_class(
                institution=institution_school, name="Class 6"
            )
            class_7 = AcademicClassService.create_class(
                institution=institution_school, name="Class 7"
            )

            # 1. Initial enrollment in Class 6 (2025)
            enr_2025 = EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_1,
                academic_year=ay_2025,
                class_grade=class_6,
                roll_number="05",
                actor_user=head_teacher,
            )

            # 2. Promote student to Class 7 (2026) with roll "02"
            enr_2026 = EnrollmentService.promote_student(
                enr_2025,
                target_academic_year=ay_2026,
                target_class_grade=class_7,
                new_roll_number="02",
                actor_user=head_teacher,
            )

            # Reload enr_2025 from database
            enr_2025.refresh_from_db()

            # Verify prior enrollment is NOT overwritten!
            assert enr_2025.class_grade_id == class_6.id
            assert enr_2025.academic_year_id == ay_2025.id
            assert enr_2025.roll_number == "05"
            assert enr_2025.status == EnrollmentStatus.PROMOTED
            assert enr_2025.end_date == ay_2026.start_date

            # Verify new enrollment
            assert enr_2026.id != enr_2025.id
            assert enr_2026.student_id == student_1.id
            assert enr_2026.class_grade_id == class_7.id
            assert enr_2026.academic_year_id == ay_2026.id
            assert enr_2026.roll_number == "02"
            assert enr_2026.status == EnrollmentStatus.ACTIVE
            assert enr_2026.previous_enrollment_id == enr_2025.id

            # Verify audit trail recorded
            audit = AuditEvent.objects.filter(
                institution_id=institution_school.id,
                action_code="enrollment.promoted",
            ).first()
            assert audit is not None
            assert audit.metadata["from_class"] == "Class 6"
            assert audit.metadata["to_class"] == "Class 7"

    def test_bulk_promote_class(self, institution_school, head_teacher, student_1, student_2):
        with tenant_context(institution_school.id):
            ay_2025 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2025",
                start_date=datetime.date(2025, 1, 1),
                end_date=datetime.date(2025, 12, 31),
            )
            ay_2026 = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
            class_8 = AcademicClassService.create_class(
                institution=institution_school, name="Class 8"
            )
            class_9 = AcademicClassService.create_class(
                institution=institution_school, name="Class 9"
            )

            EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_1,
                academic_year=ay_2025,
                class_grade=class_8,
                roll_number="01",
            )
            EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_2,
                academic_year=ay_2025,
                class_grade=class_8,
                roll_number="02",
            )

            promoted = EnrollmentService.bulk_promote_class(
                institution=institution_school,
                source_class=class_8,
                source_academic_year=ay_2025,
                target_class=class_9,
                target_academic_year=ay_2026,
                actor_user=head_teacher,
            )

            assert len(promoted) == 2
            assert all(e.class_grade_id == class_9.id for e in promoted)
            assert all(e.academic_year_id == ay_2026.id for e in promoted)
            assert all(e.status == EnrollmentStatus.ACTIVE for e in promoted)

            old_enrollments = Enrollment.objects.filter(
                institution=institution_school,
                academic_year=ay_2025,
            )
            assert all(e.status == EnrollmentStatus.PROMOTED for e in old_enrollments)

    def test_withdraw_student(self, institution_school, head_teacher, student_1):
        with tenant_context(institution_school.id):
            ay = AcademicYearService.create_academic_year(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
            cls = AcademicClassService.create_class(institution=institution_school, name="Class 6")
            enr = EnrollmentService.enroll_student(
                institution=institution_school,
                student=student_1,
                academic_year=ay,
                class_grade=cls,
                roll_number="01",
            )

            withdrawn = EnrollmentService.withdraw_student(
                enr,
                effective_date=datetime.date(2026, 6, 30),
                remarks="Family relocated",
                actor_user=head_teacher,
            )
            assert withdrawn.status == EnrollmentStatus.WITHDRAWN
            assert withdrawn.end_date == datetime.date(2026, 6, 30)
            assert "Family relocated" in withdrawn.remarks
            assert AuditEvent.all_objects.filter(
                institution=institution_school, action_code="enrollment.withdrawn"
            ).exists()
