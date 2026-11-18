"""Shared fixtures for the Teacher Profiles test suite (OCE-39 / M5.3)."""

import pytest
from rest_framework.test import APIClient

from apps.academic.models import Subject
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionType
from apps.teachers.models import TeacherProfile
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
        code="dmhs-teachers",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-teachers",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_coaching(db):
    return Institution.objects.create(
        name="Uddipon Coaching Academy",
        code="uddipon-teachers",
        institution_type=InstitutionType.COACHING_CENTER,
    )


def _make_user(phone: str, name: str) -> User:
    return User.objects.create_user(
        phone_number=phone,
        pin="1357",
        name=name,
        status=UserStatus.ACTIVE,
    )


@pytest.fixture
def head_teacher(db, institution_school):
    user = _make_user("+8801811100001", "Principal Rahman")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def teacher_user(db, institution_school):
    user = _make_user("+8801811100002", "Teacher Amina")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def authorized_staff(db, institution_school):
    user = _make_user("+8801811100003", "Staff Hasan")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.AUTHORIZED_STAFF,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_user(db, institution_school):
    user = _make_user("+8801811100004", "Student Tanvir")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def other_director(db, institution_other):
    user = _make_user("+8801811100005", "Director Other")
    add_institution_membership(
        user=user,
        institution=institution_other,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def coaching_director(db, institution_coaching):
    user = _make_user("+8801811100006", "Director Kabir")
    add_institution_membership(
        user=user,
        institution=institution_coaching,
        role=UserRole.COACHING_DIRECTOR,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def other_teacher_profile(db, institution_other, other_director):
    membership = InstitutionMembership.all_objects.get(
        user=other_director, institution=institution_other, role=UserRole.HEAD_TEACHER
    )
    with tenant_context(institution_other.id):
        return TeacherProfile.objects.create(
            institution=institution_other,
            membership=membership,
            name_bn="অন্য শিক্ষক",
            name_en="Other Teacher",
            employee_code="OTH-001",
        )


@pytest.fixture
def teacher_membership(db, teacher_user, institution_school):
    return InstitutionMembership.all_objects.get(
        user=teacher_user, institution=institution_school, role=UserRole.TEACHER
    )


@pytest.fixture
def head_membership(db, head_teacher, institution_school):
    return InstitutionMembership.all_objects.get(
        user=head_teacher, institution=institution_school, role=UserRole.HEAD_TEACHER
    )


@pytest.fixture
def teacher_profile(db, institution_school, teacher_membership):
    with tenant_context(institution_school.id):
        return TeacherProfile.objects.create(
            institution=institution_school,
            membership=teacher_membership,
            name_bn="আমিনা খাতুন",
            name_en="Amina Khatun",
            employee_code="EMP-001",
            designation="Assistant Teacher (Mathematics)",
        )


@pytest.fixture
def head_profile(db, institution_school, head_membership):
    with tenant_context(institution_school.id):
        return TeacherProfile.objects.create(
            institution=institution_school,
            membership=head_membership,
            name_bn="রহমান সাহেব",
            name_en="Principal Rahman",
            employee_code="EMP-000",
            designation="Assistant Head Teacher",
        )


@pytest.fixture
def subject_math(db, institution_school):
    with tenant_context(institution_school.id):
        return Subject.objects.create(
            institution=institution_school,
            name="সাধারণ গণিত",
            code="MATH",
        )


@pytest.fixture
def subject_physics(db, institution_school):
    with tenant_context(institution_school.id):
        return Subject.objects.create(
            institution=institution_school,
            name="পদার্থবিজ্ঞান",
            code="PHY",
        )


@pytest.fixture
def subject_other(db, institution_other):
    with tenant_context(institution_other.id):
        return Subject.objects.create(
            institution=institution_other,
            name="ইংরেজি",
            code="ENG",
        )


def auth_client(client, user, institution):
    token = create_access_token(user)
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {token}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client
