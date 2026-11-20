"""Tests for the load-test data seeding command (OCE-84)."""

from io import StringIO

import pytest
from django.core.management import call_command

from apps.academic.models import Enrollment
from apps.attendance.models import AttendanceRecord
from apps.institutions.models import Institution
from apps.students.models import StudentProfile
from apps.users.models import Guardian


@pytest.mark.django_db
def test_seed_loadtest_data_creates_reproducible_fixture():
    call_command(
        "seed_loadtest_data",
        code="loadtest-test",
        students=2,
        classes=1,
        periods=2,
        days=2,
        stdout=StringIO(),
    )

    institution = Institution.objects.get(code="loadtest-test")
    assert StudentProfile.all_objects.filter(institution=institution).count() == 2
    assert Enrollment.all_objects.filter(institution=institution).count() == 2
    assert Guardian.all_objects.filter(institution=institution).count() == 2
    assert AttendanceRecord.all_objects.filter(institution=institution).count() == 4
    assert institution.settings.get("plan") == "PREMIUM"
