"""Fixtures for OCE-55 communications tests."""

from __future__ import annotations

import datetime

import pytest
from rest_framework.test import APIClient

from apps.academic.constants import EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment
from apps.attendance.models import AttendancePeriod, AttendanceRecord
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionType
from apps.students.models import StudentProfile
from apps.users.models import (
    Guardian,
    InstitutionMembership,
    MembershipStatus,
    StudentGuardian,
    User,
    UserRole,
    UserStatus,
)
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token


@pytest.fixture
def institution(db):
    return Institution.objects.create(
        name="Communication School",
        code="comm-school",
        institution_type=InstitutionType.SCHOOL,
        settings={"plan": "PREMIUM"},
    )


@pytest.fixture
def head_teacher(db, institution):
    user = User.objects.create_user(
        phone_number="+8801799900001", pin="1357", name="Comm Head", status=UserStatus.ACTIVE
    )
    add_institution_membership(
        user=user,
        institution=institution,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def academic_year(db, institution):
    return AcademicYear.objects.create(
        institution=institution,
        name="2026",
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 12, 31),
        is_active=True,
    )


@pytest.fixture
def class_ten(db, institution, academic_year):
    with tenant_context(institution.id):
        return AcademicClass.objects.create(
            institution=institution,
            name="Class 10",
            code="comm-c10",
            academic_year=academic_year,
        )


@pytest.fixture
def student(db, institution, class_ten, academic_year):
    user = User.objects.create_user(
        phone_number="+8801799900002", pin="1357", name="Comm Student", status=UserStatus.ACTIVE
    )
    add_institution_membership(
        user=user,
        institution=institution,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
    )
    profile = StudentProfile.all_objects.create(
        institution=institution,
        user=user,
        student_id="COMM-ST-1",
        name_en="Comm Student",
        name_bn="কমিউনিকেশন শিক্ষার্থী",
        status="ACTIVE",
    )
    enrollment = Enrollment.objects.create(
        institution=institution,
        student=user,
        academic_year=academic_year,
        class_grade=class_ten,
        status=EnrollmentStatus.ACTIVE,
        start_date=academic_year.start_date,
    )
    return {"user": user, "profile": profile, "enrollment": enrollment}


@pytest.fixture
def guardian(db, institution, student):
    record = Guardian.all_objects.create(
        institution=institution,
        name="Comm Guardian",
        phone_number="+8801799900003",
        email="guardian@example.com",
        relationship_label="Father",
    )
    StudentGuardian.all_objects.create(
        institution=institution,
        student=student["user"],
        guardian=record,
        relationship="FATHER",
        relationship_label="Father",
        is_primary=True,
        can_receive_sms=True,
    )
    return record


@pytest.fixture
def period(db, institution, head_teacher):
    return AttendancePeriod.all_objects.create(
        institution=institution,
        name="Period 1",
        period_number=1,
        start_time=datetime.time(8, 0),
        end_time=datetime.time(8, 45),
        is_active=True,
    )


@pytest.fixture
def attendance_absent(db, institution, student, period, head_teacher):
    membership = InstitutionMembership.all_objects.get(user=head_teacher, institution=institution)
    with tenant_context(institution.id):
        return AttendanceRecord.all_objects.create(
            institution=institution,
            enrollment=student["enrollment"],
            attendance_date=datetime.date(2026, 1, 5),
            period=period,
            status="ABSENT",
            recorded_by_membership=membership,
        )


def auth_client(user, institution):
    client = APIClient()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {create_access_token(user)}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client
