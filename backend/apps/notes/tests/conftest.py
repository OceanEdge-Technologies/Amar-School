"""Fixtures for the class notes test suite (OCE-47 / M5.11)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework.test import APIClient

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Subject
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionType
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
        code="dmhs-notes",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-notes",
        institution_type=InstitutionType.SCHOOL,
    )


def _user(phone: str, name: str, **extra) -> User:
    return User.objects.create_user(
        phone_number=phone,
        pin="1357",
        name=name,
        status=UserStatus.ACTIVE,
        **extra,
    )


@pytest.fixture
def teacher_user(db, institution_school):
    user = _user("+8801711100001", "Teacher Amina")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def head_teacher(db, institution_school):
    user = _user("+8801711100002", "Principal Rahman")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def other_teacher(db, institution_school):
    user = _user("+8801711100003", "Teacher Karim")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def student_user(db, institution_school):
    user = _user("+8801711100004", "Student Tanvir")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def authorized_staff(db, institution_school):
    user = _user("+8801711100005", "Staff Hasan")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.AUTHORIZED_STAFF,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def other_school_teacher(db, institution_other):
    user = _user("+8801711100006", "Other School Teacher")
    add_institution_membership(
        user=user,
        institution=institution_other,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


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


@pytest.fixture
def subject_math(db, institution_school):
    with tenant_context(institution_school.id):
        return Subject.objects.create(
            institution=institution_school, name="Mathematics", code="MATH"
        )


@pytest.fixture
def subject_other(db, institution_other):
    with tenant_context(institution_other.id):
        return Subject.objects.create(institution=institution_other, name="Physics", code="PHY")


@pytest.fixture
def student_enrollment(db, institution_school, student_user, class_ten, academic_year):
    with tenant_context(institution_school.id):
        return Enrollment.objects.create(
            institution=institution_school,
            student=student_user,
            academic_year=academic_year,
            class_grade=class_ten,
            status=EnrollmentStatus.ACTIVE,
            start_date=datetime.date(2026, 1, 1),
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
def teacher_membership(db, teacher_user, institution_school):
    return InstitutionMembership.all_objects.get(user=teacher_user, institution=institution_school)
