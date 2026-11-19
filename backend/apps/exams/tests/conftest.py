"""Fixtures for exam setup tests (OCE-41 / M5.5)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework.test import APIClient

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Subject
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionType
from apps.students.models import StudentProfile
from apps.users.models import MembershipStatus, User, UserRole, UserStatus
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def institution_school(db):
    return Institution.objects.create(
        name="Dhaka Model High School",
        code="dmhs-exams",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-exams",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_coaching(db):
    return Institution.objects.create(
        name="Uddipon Coaching Academy",
        code="uddipon-exams",
        institution_type=InstitutionType.COACHING_CENTER,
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
def teacher_user(db, institution_school):
    return _user("+8801744400001", "Teacher Amina", UserRole.TEACHER, institution_school)


@pytest.fixture
def other_teacher(db, institution_school):
    return _user("+8801744400002", "Teacher Karim", UserRole.TEACHER, institution_school)


@pytest.fixture
def head_teacher(db, institution_school):
    return _user(
        "+8801744400003",
        "Principal Rahman",
        UserRole.HEAD_TEACHER,
        institution_school,
        primary=True,
    )


@pytest.fixture
def student_user(db, institution_school):
    return _user(
        "+8801744400004", "Student Tanvir", UserRole.STUDENT, institution_school, primary=True
    )


@pytest.fixture
def coaching_director(db, institution_coaching):
    return _user(
        "+8801744400005",
        "Director Kabir",
        UserRole.COACHING_DIRECTOR,
        institution_coaching,
        primary=True,
    )


@pytest.fixture
def other_teacher_user(db, institution_other):
    return _user(
        "+8801744400006", "Other Teacher", UserRole.TEACHER, institution_other, primary=True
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
def subject_math(db, institution_school):
    with tenant_context(institution_school.id):
        return Subject.objects.create(
            institution=institution_school, name="Mathematics", code="MATH"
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
def other_subject(db, institution_other):
    with tenant_context(institution_other.id):
        return Subject.objects.create(institution=institution_other, name="Physics", code="PHY")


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
def other_client(other_teacher_user, institution_other):
    return auth_client(APIClient(), other_teacher_user, institution_other)


@pytest.fixture
def coaching_client(coaching_director, institution_coaching):
    return auth_client(APIClient(), coaching_director, institution_coaching)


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
def other_student(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801744400010",
        pin="1357",
        name="Student Farhana",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
    )
    return _profile(institution_school, user, "ST-2026-1002", "ফারহানা")


@pytest.fixture
def enrollment_one(db, institution_school, student_user, class_ten, academic_year):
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
def enrollment_two(db, institution_school, other_student, class_ten, academic_year):
    with tenant_context(institution_school.id):
        return Enrollment.objects.create(
            institution=institution_school,
            student=other_student.user,
            academic_year=academic_year,
            class_grade=class_ten,
            status=EnrollmentStatus.ACTIVE,
            start_date=academic_year.start_date,
            roll_number="02",
        )
