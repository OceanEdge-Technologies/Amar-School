"""Shared fixtures for Student Profiles test suite (OCE-38 / M5.2)."""

import datetime

import pytest
from rest_framework.test import APIClient

from apps.academic.constants import AcademicYearStatus, ClassType
from apps.academic.models import AcademicClass, AcademicYear
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionType
from apps.students.constants import BloodGroup, Gender, StudentStatus
from apps.students.models import StudentProfile
from apps.users.models import (
    Guardian,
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
        code="dmhs-students",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_coaching(db):
    return Institution.objects.create(
        name="Uddipon Coaching Academy",
        code="uddipon-students",
        institution_type=InstitutionType.COACHING_CENTER,
    )


@pytest.fixture
def institution_other(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-students",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def head_teacher(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801711100001",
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
        phone_number="+8801711100002",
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
        phone_number="+8801711100003",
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
def authorized_staff(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801711100004",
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
def student_user_1(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801711100005",
        pin="1357",
        name="Tanvir Hasan",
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
def student_user_2(db, institution_school):
    user = User.objects.create_user(
        phone_number="+8801711100006",
        pin="1357",
        name="Sadia Akter",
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
def student_user_other(db, institution_other):
    user = User.objects.create_user(
        phone_number="+8801711100007",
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


@pytest.fixture
def guardian_record(db, institution_school):
    with tenant_context(institution_school.id):
        return Guardian.objects.create(
            institution=institution_school,
            name="Abdul Hasan (Parent)",
            phone_number="+8801711100008",
            relationship_label="Father",
        )


@pytest.fixture
def academic_year_2026(db, institution_school):
    with tenant_context(institution_school.id):
        return AcademicYear.objects.create(
            institution=institution_school,
            name="2026 Academic Year",
            code="AY-2026",
            start_date=datetime.date(2026, 1, 1),
            end_date=datetime.date(2026, 12, 31),
            status=AcademicYearStatus.ACTIVE,
        )


@pytest.fixture
def class_grade_9(db, institution_school, academic_year_2026):
    with tenant_context(institution_school.id):
        return AcademicClass.objects.create(
            institution=institution_school,
            academic_year=academic_year_2026,
            name="Class 9",
            code="CLS-9",
            class_type=ClassType.CLASS_GRADE,
            sort_order=9,
        )


@pytest.fixture
def student_profile_1(db, institution_school, student_user_1):
    with tenant_context(institution_school.id):
        mem = InstitutionMembership.all_objects.get(
            user=student_user_1, institution=institution_school
        )
        return StudentProfile.objects.create(
            institution=institution_school,
            user=student_user_1,
            membership=mem,
            student_id="STU-2026-0001",
            admission_number="ADM-2026-001",
            name_en="Tanvir Hasan",
            name_bn="তানভীর হাসান",
            date_of_birth=datetime.date(2010, 5, 15),
            gender=Gender.MALE,
            blood_group=BloodGroup.B_POSITIVE,
            emergency_contact="+8801711100008",
            address="Dhanmondi, Dhaka",
            status=StudentStatus.ACTIVE,
        )


@pytest.fixture
def student_profile_2(db, institution_school, student_user_2):
    with tenant_context(institution_school.id):
        mem = InstitutionMembership.all_objects.get(
            user=student_user_2, institution=institution_school
        )
        return StudentProfile.objects.create(
            institution=institution_school,
            user=student_user_2,
            membership=mem,
            student_id="STU-2026-0002",
            admission_number="ADM-2026-002",
            name_en="Sadia Akter",
            name_bn="সাদিয়া আক্তার",
            date_of_birth=datetime.date(2010, 8, 20),
            gender=Gender.FEMALE,
            blood_group=BloodGroup.O_POSITIVE,
            emergency_contact="+8801711100099",
            address="Gulshan, Dhaka",
            status=StudentStatus.ACTIVE,
        )


def auth_client(client, user, institution):
    token = create_access_token(user)
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {token}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client
