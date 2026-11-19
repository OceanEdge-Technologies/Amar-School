"""Fixtures for attendance tests (OCE-40 / M5.4)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework.test import APIClient

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Holiday
from apps.attendance.services import AttendanceService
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
        code="dmhs-attendance",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-attendance",
        institution_type=InstitutionType.SCHOOL,
    )


def _user(phone: str, name: str, role: str, institution, primary=False):
    user = User.objects.create_user(
        phone_number=phone,
        pin="1357",
        name=name,
        status=UserStatus.ACTIVE,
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
def teacher_user(db, institution_school):
    return _user("+8801733300001", "Teacher Amina", UserRole.TEACHER, institution_school)


@pytest.fixture
def head_teacher(db, institution_school):
    return _user(
        "+8801733300002",
        "Principal Rahman",
        UserRole.HEAD_TEACHER,
        institution_school,
        primary=True,
    )


@pytest.fixture
def student_user(db, institution_school):
    return _user(
        "+8801733300003", "Student Tanvir", UserRole.STUDENT, institution_school, primary=True
    )


@pytest.fixture
def other_student_user(db, institution_school):
    return _user("+8801733300004", "Student Farhana", UserRole.STUDENT, institution_school)


@pytest.fixture
def authorized_staff(db, institution_school):
    return _user("+8801733300005", "Staff Hasan", UserRole.AUTHORIZED_STAFF, institution_school)


@pytest.fixture
def other_teacher(db, institution_other):
    return _user(
        "+8801733300006", "Other Teacher", UserRole.TEACHER, institution_other, primary=True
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
def academic_year_other(db, institution_other):
    return AcademicYear.objects.create(
        institution=institution_other,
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
def class_nine(db, institution_school, academic_year):
    with tenant_context(institution_school.id):
        return AcademicClass.objects.create(
            institution=institution_school,
            name="Class 9",
            code="c9",
            academic_year=academic_year,
        )


@pytest.fixture
def other_class(db, institution_other, academic_year_other):
    with tenant_context(institution_other.id):
        return AcademicClass.objects.create(
            institution=institution_other,
            name="Other Class",
            code="oc",
            academic_year=academic_year_other,
        )


def _profile(institution, user, student_id, name):
    return StudentProfile.all_objects.create(
        institution=institution,
        user=user,
        student_id=student_id,
        name_bn=name,
        name_en=name,
        status="ACTIVE",
    )


@pytest.fixture
def student_profile(db, institution_school, student_user):
    return _profile(institution_school, student_user, "ST-2026-1001", "তানভীর")


@pytest.fixture
def other_student_profile(db, institution_school, other_student_user):
    return _profile(institution_school, other_student_user, "ST-2026-1002", "ফারহানা")


def _enrollment(institution, student, class_obj, year, status=EnrollmentStatus.ACTIVE):
    with tenant_context(institution.id):
        return Enrollment.objects.create(
            institution=institution,
            student=student,
            academic_year=year,
            class_grade=class_obj,
            status=status,
            start_date=year.start_date,
        )


@pytest.fixture
def enrollment_one(db, institution_school, student_user, class_ten, academic_year):
    return _enrollment(institution_school, student_user, class_ten, academic_year)


@pytest.fixture
def enrollment_two(db, institution_school, other_student_user, class_ten, academic_year):
    return _enrollment(institution_school, other_student_user, class_ten, academic_year)


@pytest.fixture
def enrollment_nine(db, institution_school, class_nine, academic_year):
    user = User.objects.create_user(
        phone_number="+8801733300007",
        pin="1357",
        name="Student Nine",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
    )
    StudentProfile.all_objects.create(
        institution=institution_school,
        user=user,
        student_id="ST-2026-1003",
        name_bn="নবম",
        name_en="Student Nine",
        status="ACTIVE",
    )
    return _enrollment(institution_school, user, class_nine, academic_year)


@pytest.fixture
def other_enrollment(db, institution_other, other_teacher, other_class, academic_year_other):
    return _enrollment(institution_other, other_teacher, other_class, academic_year_other)


@pytest.fixture
def period_morning(db, institution_school, head_teacher):
    membership = InstitutionMembership.all_objects.get(
        user=head_teacher, institution=institution_school
    )
    return AttendanceService.create_period(
        institution=institution_school,
        actor_user=head_teacher,
        actor_membership=membership,
        name="Period 1",
        start_time=datetime.time(8, 0),
        end_time=datetime.time(8, 45),
        period_number=1,
    )


@pytest.fixture
def period_second(db, institution_school, head_teacher):
    membership = InstitutionMembership.all_objects.get(
        user=head_teacher, institution=institution_school
    )
    return AttendanceService.create_period(
        institution=institution_school,
        actor_user=head_teacher,
        actor_membership=membership,
        name="Period 2",
        start_time=datetime.time(9, 0),
        end_time=datetime.time(9, 45),
        period_number=2,
    )


@pytest.fixture
def holiday(db, institution_school):
    return Holiday.objects.create(
        institution=institution_school,
        name="Winter Break",
        start_date=datetime.date(2026, 12, 20),
        end_date=datetime.date(2026, 12, 25),
    )


def auth_client(client, user, institution):
    token = create_access_token(user)
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {token}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client


@pytest.fixture
def teacher_client(teacher_user, institution_school):
    return auth_client(APIClient(), teacher_user, institution_school)


@pytest.fixture
def head_client(head_teacher, institution_school):
    return auth_client(APIClient(), head_teacher, institution_school)


@pytest.fixture
def student_client(student_user, institution_school):
    return auth_client(APIClient(), student_user, institution_school)


@pytest.fixture
def staff_client(authorized_staff, institution_school):
    return auth_client(APIClient(), authorized_staff, institution_school)


@pytest.fixture
def other_client(other_teacher, institution_other):
    return auth_client(APIClient(), other_teacher, institution_other)
