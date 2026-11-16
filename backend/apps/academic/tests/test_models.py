"""Tests for Academic Structure data models, invariants, and constraints (OCE-37)."""

import datetime

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError

from apps.academic.constants import (
    AcademicYearStatus,
    ClassType,
    EnrollmentStatus,
    HolidayType,
)
from apps.academic.models import (
    AcademicClass,
    AcademicYear,
    Enrollment,
    Holiday,
    Section,
)
from apps.institutions.context import tenant_context


@pytest.mark.django_db
class TestAcademicYearModel:
    """Tests for AcademicYear model constraints and lifecycle."""

    def test_create_academic_year(self, institution_school):
        with tenant_context(institution_school.id):
            ay = AcademicYear.objects.create(
                institution=institution_school,
                name="2026 Academic Year",
                code="ay-2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                status=AcademicYearStatus.PLANNED,
                is_active=False,
            )
            assert ay.name == "2026 Academic Year"
            assert ay.status == AcademicYearStatus.PLANNED
            assert not ay.is_active
            assert "2026" in str(ay)

    def test_end_date_before_start_date_fails_validation(self, institution_school):
        with tenant_context(institution_school.id):
            ay = AcademicYear(
                institution=institution_school,
                name="Invalid Dates Year",
                start_date=datetime.date(2026, 12, 31),
                end_date=datetime.date(2026, 1, 1),
            )
            with pytest.raises(ValidationError):
                ay.clean()

    def test_unique_academic_year_name_per_institution(self, institution_school):
        with tenant_context(institution_school.id):
            AcademicYear.objects.create(
                institution=institution_school,
                name="Duplicate Year",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
            with pytest.raises(IntegrityError):
                AcademicYear.objects.create(
                    institution=institution_school,
                    name="Duplicate Year",
                    start_date=datetime.date(2027, 1, 1),
                    end_date=datetime.date(2027, 12, 31),
                )

    def test_activate_transitions_previously_active_year(self, institution_school):
        with tenant_context(institution_school.id):
            year_1 = AcademicYear.objects.create(
                institution=institution_school,
                name="Year 2025",
                start_date=datetime.date(2025, 1, 1),
                end_date=datetime.date(2025, 12, 31),
                is_active=True,
                status=AcademicYearStatus.ACTIVE,
            )
            year_2 = AcademicYear.objects.create(
                institution=institution_school,
                name="Year 2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=False,
                status=AcademicYearStatus.PLANNED,
            )

            # Activate year 2
            year_2.activate()

            year_1.refresh_from_db()
            year_2.refresh_from_db()

            assert year_2.is_active is True
            assert year_2.status == AcademicYearStatus.ACTIVE
            assert year_1.is_active is False
            assert year_1.status == AcademicYearStatus.COMPLETED

    def test_archive_and_complete(self, institution_school):
        with tenant_context(institution_school.id):
            ay = AcademicYear.objects.create(
                institution=institution_school,
                name="Year to Archive",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=True,
                status=AcademicYearStatus.ACTIVE,
            )
            ay.archive()
            ay.refresh_from_db()
            assert ay.status == AcademicYearStatus.ARCHIVED
            assert ay.is_active is False

            ay.complete()
            ay.refresh_from_db()
            assert ay.status == AcademicYearStatus.COMPLETED
            assert ay.is_active is False


@pytest.mark.django_db
class TestAcademicClassModel:
    """Tests for AcademicClass model for schools and coaching batches."""

    def test_school_class_defaults_to_class_grade(self, institution_school):
        with tenant_context(institution_school.id):
            cls = AcademicClass.objects.create(
                institution=institution_school,
                name="Class 7",
                code="c7",
                sort_order=7,
                capacity=60,
            )
            assert cls.class_type == ClassType.CLASS_GRADE
            assert cls.is_active is True
            assert "Class 7" in str(cls)

    def test_coaching_batch_auto_detects_coaching_type(self, institution_coaching):
        with tenant_context(institution_coaching.id):
            batch = AcademicClass.objects.create(
                institution=institution_coaching,
                name="HSC Physics Batch A",
                code="phys-a",
                capacity=40,
            )
            assert batch.class_type == ClassType.COACHING_BATCH
            assert "(Batch)" in str(batch)

    def test_soft_archival(self, institution_school):
        with tenant_context(institution_school.id):
            cls = AcademicClass.objects.create(
                institution=institution_school,
                name="Old Grade",
            )
            cls.is_active = False
            cls.save()
            cls.refresh_from_db()
            assert cls.is_active is False


@pytest.mark.django_db
class TestSectionModel:
    """Tests for future-compatible Section model in database (DEC-05)."""

    def test_create_section(self, institution_school):
        with tenant_context(institution_school.id):
            cls = AcademicClass.objects.create(
                institution=institution_school,
                name="Class 8",
            )
            sec = Section.objects.create(
                institution=institution_school,
                class_grade=cls,
                name="Padma",
                capacity=40,
            )
            assert sec.name == "Padma"
            assert sec.class_grade == cls
            assert sec.is_active is True
            assert "Padma" in str(sec)

    def test_unique_section_name_per_class(self, institution_school):
        with tenant_context(institution_school.id):
            cls = AcademicClass.objects.create(
                institution=institution_school,
                name="Class 9",
            )
            Section.objects.create(
                institution=institution_school,
                class_grade=cls,
                name="A",
            )
            with pytest.raises(IntegrityError):
                Section.objects.create(
                    institution=institution_school,
                    class_grade=cls,
                    name="A",
                )


@pytest.mark.django_db
class TestHolidayModel:
    """Tests for Holiday calendar model."""

    def test_create_holiday(self, institution_school):
        with tenant_context(institution_school.id):
            h = Holiday.objects.create(
                institution=institution_school,
                name="Independence Day",
                start_date=datetime.date(2026, 3, 26),
                end_date=datetime.date(2026, 3, 26),
                holiday_type=HolidayType.NATIONAL,
            )
            assert h.name == "Independence Day"
            assert h.holiday_type == HolidayType.NATIONAL
            assert "Independence Day" in str(h)

    def test_holiday_end_before_start_validation(self, institution_school):
        with tenant_context(institution_school.id):
            h = Holiday(
                institution=institution_school,
                name="Invalid Holiday",
                start_date=datetime.date(2026, 5, 10),
                end_date=datetime.date(2026, 5, 1),
            )
            with pytest.raises(ValidationError):
                h.clean()


@pytest.mark.django_db
class TestEnrollmentModel:
    """Tests for Enrollment model and historical preservation constraints."""

    def test_create_enrollment(self, institution_school, student_1):
        with tenant_context(institution_school.id):
            ay = AcademicYear.objects.create(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                is_active=True,
            )
            cls = AcademicClass.objects.create(
                institution=institution_school,
                name="Class 6",
            )
            enr = Enrollment.objects.create(
                institution=institution_school,
                student=student_1,
                academic_year=ay,
                class_grade=cls,
                roll_number="01",
                start_date=datetime.date(2026, 1, 1),
                status=EnrollmentStatus.ACTIVE,
            )
            assert enr.student == student_1
            assert enr.roll_number == "01"
            assert enr.status == EnrollmentStatus.ACTIVE
            assert "Roll 01" in str(enr)

    def test_active_enrollment_uniqueness_per_student_and_year(self, institution_school, student_1):
        with tenant_context(institution_school.id):
            ay = AcademicYear.objects.create(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
            cls1 = AcademicClass.objects.create(institution=institution_school, name="Class 6")
            cls2 = AcademicClass.objects.create(institution=institution_school, name="Class 7")

            Enrollment.objects.create(
                institution=institution_school,
                student=student_1,
                academic_year=ay,
                class_grade=cls1,
                roll_number="01",
                start_date=datetime.date(2026, 1, 1),
                status=EnrollmentStatus.ACTIVE,
            )

            # Second active enrollment in same year fails
            with pytest.raises(IntegrityError):
                Enrollment.objects.create(
                    institution=institution_school,
                    student=student_1,
                    academic_year=ay,
                    class_grade=cls2,
                    roll_number="02",
                    start_date=datetime.date(2026, 1, 1),
                    status=EnrollmentStatus.ACTIVE,
                )

    def test_unique_active_roll_number_per_class_and_year(
        self, institution_school, student_1, student_2
    ):
        with tenant_context(institution_school.id):
            ay = AcademicYear.objects.create(
                institution=institution_school,
                name="2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
            cls = AcademicClass.objects.create(institution=institution_school, name="Class 6")

            Enrollment.objects.create(
                institution=institution_school,
                student=student_1,
                academic_year=ay,
                class_grade=cls,
                roll_number="10",
                start_date=datetime.date(2026, 1, 1),
                status=EnrollmentStatus.ACTIVE,
            )

            with pytest.raises(IntegrityError):
                Enrollment.objects.create(
                    institution=institution_school,
                    student=student_2,
                    academic_year=ay,
                    class_grade=cls,
                    roll_number="10",
                    start_date=datetime.date(2026, 1, 1),
                    status=EnrollmentStatus.ACTIVE,
                )

    def test_cross_tenant_validation_in_clean(
        self, institution_school, institution_other, student_1
    ):
        with tenant_context(institution_other.id):
            ay_other = AcademicYear.objects.create(
                institution=institution_other,
                name="2026 Other",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
            )
        with tenant_context(institution_school.id):
            cls = AcademicClass.objects.create(institution=institution_school, name="Class 6")

            enr = Enrollment(
                institution=institution_school,
                student=student_1,
                academic_year=ay_other,
                class_grade=cls,
                start_date=datetime.date(2026, 1, 1),
            )
            with pytest.raises(ValidationError):
                enr.clean()
