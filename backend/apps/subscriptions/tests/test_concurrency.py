"""PostgreSQL concurrency coverage for plan student limits (D57/D62)."""

from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

import pytest
from django.db import close_old_connections, connection, connections

from apps.institutions.models import Institution
from apps.students.models import StudentProfile
from apps.students.services import StudentService
from apps.subscriptions.exceptions import StudentLimitReached
from apps.subscriptions.services import SubscriptionService
from apps.users.models import User, UserStatus

pytestmark = pytest.mark.skipif(
    connection.vendor != "postgresql",
    reason="Row-level locking concurrency requires PostgreSQL.",
)


def _seed_student(institution, student_id: str):
    user = User.objects.create_user(
        phone_number=f"+88015{User.objects.count() % 100000000:08d}",
        name=f"Student {student_id}",
        status=UserStatus.ACTIVE,
    )
    return StudentProfile.all_objects.create(
        institution=institution,
        user=user,
        student_id=student_id,
        status="ACTIVE",
    )


@pytest.mark.django_db(transaction=True)
def test_concurrent_creates_cannot_exceed_hard_cap(plans, institution_school, owner):
    plan = SubscriptionService.create_plan(
        code="CONCURRENT",
        name="Concurrent",
        institution_type="SCHOOL",
        price_amount=Decimal("100.00"),
        student_limit=2,
    )
    SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)
    _seed_student(institution_school, "BASE")

    barrier = threading.Barrier(2)

    def attempt(student_id: str) -> str:
        close_old_connections()
        try:
            institution = Institution.objects.get(pk=institution_school.pk)
            barrier.wait(timeout=10)
            StudentService.create_student(
                institution=institution,
                student_id=student_id,
                name_en=f"Concurrent {student_id}",
            )
            return "created"
        except StudentLimitReached:
            return "blocked"
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(attempt, ["C1", "C2"]))

    assert sorted(outcomes) == ["blocked", "created"]
    assert (
        StudentProfile.all_objects.filter(
            institution=institution_school, is_archived=False, status="ACTIVE"
        ).count()
        == 2
    )
