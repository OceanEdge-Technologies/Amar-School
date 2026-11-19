"""Fixtures for restricted student document tests (OCE-48 / M5.12)."""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient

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
        code="dmhs-documents",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-documents",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_coaching(db):
    return Institution.objects.create(
        name="Uddipon Coaching Academy",
        code="uddipon-documents",
        institution_type=InstitutionType.COACHING_CENTER,
    )


def _user(phone: str, name: str, **extra) -> User:
    return User.objects.create_user(
        phone_number=phone,
        pin="1357",
        name=name,
        status=UserStatus.ACTIVE,
        **extra,
    )


def _membership(user, institution, role, primary=False):
    add_institution_membership(
        user=user,
        institution=institution,
        role=role,
        status=MembershipStatus.ACTIVE,
        is_primary=primary,
    )


@pytest.fixture
def head_teacher(db, institution_school):
    user = _user("+8801722200001", "Principal Rahman")
    _membership(user, institution_school, UserRole.HEAD_TEACHER, primary=True)
    return user


@pytest.fixture
def authorized_staff(db, institution_school):
    user = _user("+8801722200002", "Staff Hasan")
    _membership(user, institution_school, UserRole.AUTHORIZED_STAFF)
    return user


@pytest.fixture
def teacher_user(db, institution_school):
    user = _user("+8801722200003", "Teacher Amina")
    _membership(user, institution_school, UserRole.TEACHER)
    return user


@pytest.fixture
def student_user(db, institution_school):
    user = _user("+8801722200004", "Student Tanvir")
    _membership(user, institution_school, UserRole.STUDENT)
    return user


@pytest.fixture
def coaching_director(db, institution_coaching):
    user = _user("+8801722200005", "Director Kabir")
    _membership(user, institution_coaching, UserRole.COACHING_DIRECTOR, primary=True)
    return user


@pytest.fixture
def other_head_teacher(db, institution_other):
    user = _user("+8801722200006", "Principal Other")
    _membership(user, institution_other, UserRole.HEAD_TEACHER, primary=True)
    return user


@pytest.fixture
def student_profile(db, institution_school):
    user = _user("+8801722200011", "Student Rahim")
    return StudentProfile.all_objects.create(
        institution=institution_school,
        user=user,
        student_id="ST-2026-1001",
        name_bn="রহিম উদ্দিন",
        name_en="Rahim Uddin",
        status="ACTIVE",
    )


@pytest.fixture
def other_student(db, institution_other):
    user = _user("+8801722200012", "Student Other")
    return StudentProfile.all_objects.create(
        institution=institution_other,
        user=user,
        student_id="ST-OTHER-1",
        name_bn="অন্য শিক্ষার্থী",
        name_en="Other Student",
        status="ACTIVE",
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
def staff_client(authorized_staff, institution_school):
    return auth_client(APIClient(), authorized_staff, institution_school)


@pytest.fixture
def teacher_client(teacher_user, institution_school):
    return auth_client(APIClient(), teacher_user, institution_school)


@pytest.fixture
def student_client(student_user, institution_school):
    return auth_client(APIClient(), student_user, institution_school)


@pytest.fixture
def coaching_client(coaching_director, institution_coaching):
    return auth_client(APIClient(), coaching_director, institution_coaching)


@pytest.fixture
def other_client(other_head_teacher, institution_other):
    return auth_client(APIClient(), other_head_teacher, institution_other)


@pytest.fixture
def head_membership(db, head_teacher, institution_school):
    return InstitutionMembership.all_objects.get(user=head_teacher, institution=institution_school)
