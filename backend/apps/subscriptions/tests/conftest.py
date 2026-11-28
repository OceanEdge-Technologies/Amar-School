"""Shared fixtures for the OCE-50 subscription test suite."""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionType
from apps.subscriptions.constants import (
    ENTITLEMENT_CATALOG,
    PLAN_SEEDS,
    STORAGE_LIMIT_BY_PLAN,
)
from apps.subscriptions.models import Entitlement, Plan, PlanEntitlement
from apps.subscriptions.services import SubscriptionService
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


@pytest.fixture(autouse=True)
def entitlement_catalog(db):
    return {
        code: Entitlement.objects.create(
            code=code,
            name=meta["name"],
            description=meta["description"],
            value_type="BOOLEAN",
        )
        for code, meta in ENTITLEMENT_CATALOG.items()
    }


@pytest.fixture
def plans(db, entitlement_catalog):
    created = {}
    for spec in PLAN_SEEDS:
        plan = Plan.objects.create(
            code=spec["code"],
            name=spec["name"],
            institution_type=spec["institution_type"],
            price_amount=spec["price_amount"],
            currency_code="BDT",
            student_limit=spec["student_limit"],
            unlimited_students=spec["unlimited_students"],
            storage_limit_bytes=STORAGE_LIMIT_BY_PLAN.get(spec["code"]),
            is_active=True,
        )
        for code, enabled in spec["entitlements"].items():
            PlanEntitlement.objects.create(
                plan=plan,
                entitlement=entitlement_catalog[code],
                enabled=enabled,
            )
        created[plan.code] = plan
    return created


@pytest.fixture
def institution_school(db):
    return Institution.objects.create(
        name="Dhaka Model High School",
        code="dmhs-subscriptions",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-subscriptions",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_coaching(db):
    return Institution.objects.create(
        name="Uddipon Coaching Academy",
        code="uddipon-subscriptions",
        institution_type=InstitutionType.COACHING_CENTER,
    )


def _make_user(phone: str, name: str, **extra) -> User:
    return User.objects.create_user(
        phone_number=phone,
        pin="1357",
        name=name,
        status=UserStatus.ACTIVE,
        **extra,
    )


@pytest.fixture
def owner(db):
    return User.objects.create_superuser(
        phone_number="+8801900000001",
        pin="2468",
        name="Platform Owner",
    )


@pytest.fixture
def staff_user(db):
    return _make_user("+8801900000002", "Owner Staff", is_staff=True)


@pytest.fixture
def head_teacher(db, institution_school):
    user = _make_user("+8801900000011", "Principal Rahman")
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
    user = _make_user("+8801900000012", "Teacher Amina")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_user(db, institution_school):
    user = _make_user("+8801900000013", "Student Tanvir")
    add_institution_membership(
        user=user,
        institution=institution_school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def other_head_teacher(db, institution_other):
    user = _make_user("+8801900000014", "Principal Other")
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
    user = _make_user("+8801900000015", "Director Kabir")
    add_institution_membership(
        user=user,
        institution=institution_coaching,
        role=UserRole.COACHING_DIRECTOR,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def basic_assignment(db, plans, institution_school, owner):
    return SubscriptionService.assign_plan(
        institution=institution_school,
        plan=plans["BASIC"],
        actor_user=owner,
    )


@pytest.fixture
def premium_assignment(db, plans, institution_school, owner):
    return SubscriptionService.assign_plan(
        institution=institution_school,
        plan=plans["PREMIUM"],
        actor_user=owner,
    )


def auth_client(client, user, institution=None):
    token = create_access_token(user)
    credentials = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
    if institution is not None:
        credentials["HTTP_X_INSTITUTION_ID"] = str(institution.id)
    client.credentials(**credentials)
    return client


@pytest.fixture
def owner_client(api_client, owner):
    return auth_client(api_client, owner)


@pytest.fixture
def head_client(api_client, head_teacher, institution_school):
    return auth_client(api_client, head_teacher, institution_school)


def make_membership(user: User, institution: Institution, role: str) -> InstitutionMembership:
    add_institution_membership(
        user=user,
        institution=institution,
        role=role,
        status=MembershipStatus.ACTIVE,
    )
    return InstitutionMembership.all_objects.get(user=user, institution=institution, role=role)
