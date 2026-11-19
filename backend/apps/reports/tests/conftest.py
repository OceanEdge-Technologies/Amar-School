"""Fixtures for report tests (OCE-49 / M5.13)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework.test import APIClient

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Subject
from apps.attendance.models import AttendancePeriod, AttendanceRecord
from apps.exams.models import Exam, ExamMark, ExamMarkEntryStatus, ExamStatus, ExamType
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionType
from apps.students.models import StudentProfile
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def institution_school(db):
    return Institution.objects.create(
        name="Dhaka Model High School",
        code="dmhs-reports",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-reports",
        institution_type=InstitutionType.SCHOOL,
    )


def _user(phone, name, role, institution, primary=False):
    user = User.objects.create_user(
        phone_number=phone, pin="1357", name=name, status=UserStatus.ACTIVE
    )
    add_institution_membership(
        user=user,
        institution=institution,
        role=role,
        status=MembershipStatus.ACTIVE,
        is_primary=primary,
    )
    return user


@pytest.fixture
def head_teacher(db, institution_school):
    return _user(
        "+8801788800001",
        "Principal Rahman",
        UserRole.HEAD_TEACHER,
        institution_school,
        primary=True,
    )


@pytest.fixture
def teacher_user(db, institution_school):
    return _user("+8801788800002", "Teacher Amina", UserRole.TEACHER, institution_school)


@pytest.fixture
def coaching_director(db, institution_school):
    return _user("+8801788800003", "Director Kabir", UserRole.COACHING_DIRECTOR, institution_school)


@pytest.fixture
def student_user(db, institution_school):
    return _user(
        "+8801788800004", "Student Tanvir", UserRole.STUDENT, institution_school, primary=True
    )


@pytest.fixture
def academic_year(db, institution_school):
    return AcademicYear.objects.create(
        institution=institution_school,
        name="2026",
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 12, 31),
        is_active=True,
    )


@pytest.fixture
def class_ten(db, institution_school, academic_year):
    with tenant_context(institution_school.id):
        return AcademicClass.objects.create(
            institution=institution_school,
            name="Class 10",
            code="c10",
            academic_year=academic_year,
        )


@pytest.fixture
def subject_math(db, institution_school):
    with tenant_context(institution_school.id):
        return Subject.objects.create(
            institution=institution_school, name="Mathematics", code="MATH"
        )


@pytest.fixture
def student_profile(db, institution_school, student_user):
    return StudentProfile.all_objects.create(
        institution=institution_school,
        user=student_user,
        student_id="ST-2026-1001",
        name_bn="তানভীর",
        name_en="Tanvir",
        status="ACTIVE",
    )


@pytest.fixture
def enrollment(db, institution_school, student_user, student_profile, class_ten, academic_year):
    with tenant_context(institution_school.id):
        return Enrollment.objects.create(
            institution=institution_school,
            student=student_user,
            academic_year=academic_year,
            class_grade=class_ten,
            status=EnrollmentStatus.ACTIVE,
            start_date=academic_year.start_date,
        )


@pytest.fixture
def period(db, institution_school, head_teacher):
    return AttendancePeriod.all_objects.create(
        institution=institution_school,
        name="Period 1",
        period_number=1,
        start_time=datetime.time(8, 0),
        end_time=datetime.time(8, 45),
        is_active=True,
    )


@pytest.fixture
def attendance_records(db, institution_school, enrollment, period, head_teacher):
    membership = InstitutionMembership.all_objects.get(
        user=head_teacher, institution=institution_school
    )
    for index, status_value in enumerate(["PRESENT", "PRESENT", "ABSENT", "APPROVED_LEAVE"]):
        AttendanceRecord.all_objects.create(
            institution=institution_school,
            enrollment=enrollment,
            attendance_date=datetime.date(2026, 1, 5 + index),
            period=period,
            status=status_value,
            recorded_by_membership=membership,
        )


@pytest.fixture
def exam_type(db, institution_school):
    return ExamType.objects.create(
        institution=institution_school, name="Midterm", requires_head_teacher_approval=False
    )


@pytest.fixture
def teacher_membership(db, teacher_user, institution_school):
    return InstitutionMembership.all_objects.get(user=teacher_user, institution=institution_school)


@pytest.fixture
def published_exam(
    db, institution_school, academic_year, class_ten, subject_math, exam_type, teacher_membership
):
    return Exam.all_objects.create(
        institution=institution_school,
        academic_year=academic_year,
        exam_type=exam_type,
        academic_class=class_ten,
        subject=subject_math,
        title="Published Exam",
        exam_date=datetime.date(2026, 2, 10),
        maximum_marks=100,
        created_by_membership=teacher_membership,
        status=ExamStatus.PUBLISHED,
        published_at=datetime.datetime(2026, 2, 15, tzinfo=datetime.UTC),
    )


@pytest.fixture
def exam_marks(db, institution_school, published_exam, enrollment, teacher_membership):
    return ExamMark.all_objects.create(
        institution=institution_school,
        exam=published_exam,
        enrollment=enrollment,
        marks_obtained=80,
        percentage=80,
        entry_status=ExamMarkEntryStatus.ENTERED,
        entered_by_membership=teacher_membership,
    )


def auth_client(client, user, institution):
    token = create_access_token(user)
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {token}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client


@pytest.fixture
def head_client(head_teacher, institution_school):
    return auth_client(APIClient(), head_teacher, institution_school)


@pytest.fixture
def teacher_client(teacher_user, institution_school):
    return auth_client(APIClient(), teacher_user, institution_school)


@pytest.fixture
def coaching_client(coaching_director, institution_school):
    return auth_client(APIClient(), coaching_director, institution_school)
