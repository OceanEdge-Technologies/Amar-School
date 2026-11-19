"""Fixtures for leave workflow tests (OCE-46 / M5.10)."""

from __future__ import annotations

import datetime

import pytest
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionType
from apps.leaves.services import LeaveService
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
        code="dmhs-leaves",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-leaves",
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
def student_user(db, institution_school):
    return _user(
        "+8801755500001", "Student Tanvir", UserRole.STUDENT, institution_school, primary=True
    )


@pytest.fixture
def other_student_user(db, institution_school):
    return _user("+8801755500002", "Student Farhana", UserRole.STUDENT, institution_school)


@pytest.fixture
def teacher_user(db, institution_school):
    return _user("+8801755500003", "Teacher Amina", UserRole.TEACHER, institution_school)


@pytest.fixture
def other_teacher(db, institution_school):
    return _user("+8801755500004", "Teacher Karim", UserRole.TEACHER, institution_school)


@pytest.fixture
def head_teacher(db, institution_school):
    return _user(
        "+8801755500005",
        "Principal Rahman",
        UserRole.HEAD_TEACHER,
        institution_school,
        primary=True,
    )


@pytest.fixture
def coaching_director(db, institution_school):
    return _user("+8801755500006", "Director Kabir", UserRole.COACHING_DIRECTOR, institution_school)


@pytest.fixture
def other_teacher_user(db, institution_other):
    return _user(
        "+8801755500007", "Other Teacher", UserRole.TEACHER, institution_other, primary=True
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


@pytest.fixture
def student_membership(db, student_user, institution_school):
    return InstitutionMembership.all_objects.get(user=student_user, institution=institution_school)


@pytest.fixture
def teacher_membership(db, teacher_user, institution_school):
    return InstitutionMembership.all_objects.get(user=teacher_user, institution=institution_school)


@pytest.fixture
def head_membership(db, head_teacher, institution_school):
    return InstitutionMembership.all_objects.get(user=head_teacher, institution=institution_school)


@pytest.fixture
def student_leave(
    db,
    institution_school,
    student_user,
    student_membership,
    student_profile,
    teacher_membership,
    head_membership,
):
    return LeaveService.submit_for_student(
        institution=institution_school,
        actor_user=student_user,
        actor_membership=student_membership,
        start_date=datetime.date(2026, 11, 17),
        end_date=datetime.date(2026, 11, 18),
        reason="Fever and rest",
    )


@pytest.fixture
def teacher_leave(db, institution_school, teacher_user, teacher_membership):
    return LeaveService.submit_for_teacher(
        institution=institution_school,
        actor_user=teacher_user,
        actor_membership=teacher_membership,
        start_date=datetime.date(2026, 11, 20),
        end_date=datetime.date(2026, 11, 21),
        reason="Family emergency",
    )


def auth_client(client, user, institution):
    token = create_access_token(user)
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {token}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client


@pytest.fixture
def student_client(student_user, institution_school):
    return auth_client(APIClient(), student_user, institution_school)


@pytest.fixture
def teacher_client(teacher_user, institution_school):
    return auth_client(APIClient(), teacher_user, institution_school)


@pytest.fixture
def head_client(head_teacher, institution_school):
    return auth_client(APIClient(), head_teacher, institution_school)


@pytest.fixture
def coaching_client(coaching_director, institution_school):
    return auth_client(APIClient(), coaching_director, institution_school)


@pytest.fixture
def other_client(other_teacher_user, institution_other):
    return auth_client(APIClient(), other_teacher_user, institution_other)
