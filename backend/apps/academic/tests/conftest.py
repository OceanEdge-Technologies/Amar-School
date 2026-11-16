"""Shared fixtures for Academic Structure tests (OCE-37)."""

import pytest
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionType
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
        code="dmhs-academic",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_coaching(db):
    return Institution.objects.create(
        name="Uddipon Coaching Academy",
        code="uddipon-academic",
        institution_type=InstitutionType.COACHING_CENTER,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Rajshahi Collegiate School",
        code="rcs-academic",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def head_teacher(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801700000001",
        pin="1357",
        name="Principal Rahman",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def coaching_director(db, institution_coaching):
    user = User.objects.create_user(
        phone_number="+8801700000002",
        pin="1357",
        name="Director Kabir",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_coaching,
        role=UserRole.COACHING_DIRECTOR,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def teacher(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801700000003",
        pin="1357",
        name="Teacher Amina",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def teacher_coaching(db, institution_coaching):
    user = User.objects.create_user(
        phone_number="+8801700000004",
        pin="1357",
        name="Mentor Faruq",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_coaching,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_1(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801700000005",
        pin="1357",
        name="Student Tanvir",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_2(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801700000006",
        pin="1357",
        name="Student Sadia",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_coaching(db, institution_coaching):
    user = User.objects.create_user(
        phone_number="+8801700000007",
        pin="1357",
        name="Coaching Student Nafis",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_coaching,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def authorized_staff(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801700000008",
        pin="1357",
        name="Staff Hasan",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.AUTHORIZED_STAFF,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_other(db, institution_other):
    user = User.objects.create_user(
        phone_number="+8801700000009",
        pin="1357",
        name="Other Student Rony",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_other,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


def auth_client(client, user, institution):
    token = create_access_token(user)
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {token}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client
