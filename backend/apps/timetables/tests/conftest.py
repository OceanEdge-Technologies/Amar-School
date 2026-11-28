"""Fixtures for timetable tests (OCE-57 / M5.21)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework.test import APIClient

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import (
    AcademicClass,
    AcademicYear,
    ClassSubject,
    ClassSubjectTeacher,
    Enrollment,
    Subject,
)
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
        code="dmhs-timetable",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-timetable",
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
        "+8801766600001",
        "Principal Rahman",
        UserRole.HEAD_TEACHER,
        institution_school,
        primary=True,
    )


@pytest.fixture
def teacher_user(db, institution_school):
    return _user("+8801766600002", "Teacher Amina", UserRole.TEACHER, institution_school)


@pytest.fixture
def other_teacher(db, institution_school):
    return _user("+8801766600003", "Teacher Karim", UserRole.TEACHER, institution_school)


@pytest.fixture
def student_user(db, institution_school):
    return _user(
        "+8801766600004",
        "Student Tanvir",
        UserRole.STUDENT,
        institution_school,
        primary=True,
    )


@pytest.fixture
def coaching_director(db, institution_school):
    return _user("+8801766600005", "Director Kabir", UserRole.COACHING_DIRECTOR, institution_school)


@pytest.fixture
def other_teacher_user(db, institution_other):
    return _user(
        "+8801766600006", "Other Teacher", UserRole.TEACHER, institution_other, primary=True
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
def enrollment(db, institution_school, student_user, class_ten, academic_year):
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
def period_one(db, institution_school, head_teacher):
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
def period_two(db, institution_school, head_teacher):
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
def teacher_membership(db, teacher_user, institution_school):
    return InstitutionMembership.all_objects.get(user=teacher_user, institution=institution_school)


@pytest.fixture
def other_teacher_membership(db, other_teacher, institution_school):
    return InstitutionMembership.all_objects.get(user=other_teacher, institution=institution_school)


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
def student_client(student_user, institution_school):
    return auth_client(APIClient(), student_user, institution_school)


@pytest.fixture
def coaching_client(coaching_director, institution_school):
    return auth_client(APIClient(), coaching_director, institution_school)


@pytest.fixture
def other_client(other_teacher_user, institution_other):
    return auth_client(APIClient(), other_teacher_user, institution_other)


@pytest.fixture(autouse=True)
def timetable_curriculum(
    db,
    institution_school,
    class_ten,
    subject_math,
    teacher_membership,
    other_teacher_membership,
):
    """Active class-subject link plus both teachers, required by D78."""
    with tenant_context(institution_school.id):
        link = ClassSubject.all_objects.create(
            institution=institution_school,
            academic_class=class_ten,
            subject=subject_math,
        )
        for teacher in (teacher_membership, other_teacher_membership):
            ClassSubjectTeacher.all_objects.create(
                institution=institution_school,
                class_subject=link,
                teacher_membership=teacher,
            )
    return link
