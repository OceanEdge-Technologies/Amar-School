"""Student-limit integration tests for OCE-50 (D56/D57/D62)."""

from __future__ import annotations

from decimal import Decimal

import pytest
from rest_framework import status

from apps.students.models import StudentProfile
from apps.subscriptions.exceptions import StudentLimitReached
from apps.subscriptions.services import SubscriptionService
from apps.users.models import User, UserStatus


def _student(institution, student_id: str, status_value: str = "ACTIVE", archived=False):
    counter = User.objects.count()
    user = User.objects.create_user(
        phone_number=f"+88016{counter:08d}",
        name=f"Student {student_id}",
        status=UserStatus.ACTIVE,
    )
    return StudentProfile.all_objects.create(
        institution=institution,
        user=user,
        student_id=student_id,
        status=status_value,
        is_archived=archived,
    )


@pytest.mark.django_db
class TestStudentLimitApi:
    def _limited_plan(self, limit: int, code: str = "LIMITED"):
        return SubscriptionService.create_plan(
            code=code,
            name=f"Limited {limit}",
            institution_type="SCHOOL",
            price_amount=Decimal("100.00"),
            student_limit=limit,
        )

    def test_creation_at_limit_returns_409_and_creates_nothing(
        self, head_client, institution_school, owner
    ):
        plan = self._limited_plan(1)
        SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)
        _student(institution_school, "S1")

        response = head_client.post(
            "/api/v1/students/",
            data={"student_id": "S2", "name_en": "Blocked Student"},
            format="json",
        )
        assert response.status_code == status.HTTP_409_CONFLICT
        body = response.json()
        assert body["error"]["code"] == "STUDENT_LIMIT_REACHED"
        assert body["error"]["details"]["limit"] == 1
        assert body["error"]["details"]["current_count"] == 1
        assert not StudentProfile.all_objects.filter(
            institution=institution_school, student_id="S2"
        ).exists()

    def test_creation_below_limit_succeeds(self, head_client, institution_school, owner):
        plan = self._limited_plan(2)
        SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)
        _student(institution_school, "S1")

        response = head_client.post(
            "/api/v1/students/",
            data={"student_id": "S2", "name_en": "Allowed Student"},
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_downgrade_keeps_existing_records_and_blocks_new_ones(
        self, head_client, institution_school, owner, plans
    ):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["PREMIUM"], actor_user=owner
        )
        for index in range(3):
            _student(institution_school, f"D{index}")

        plan = self._limited_plan(2, code="DOWNGRADE")
        SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)

        assert StudentProfile.all_objects.filter(institution=institution_school).count() == 3
        response = head_client.post(
            "/api/v1/students/",
            data={"student_id": "D-NEW", "name_en": "Over Limit"},
            format="json",
        )
        assert response.status_code == status.HTTP_409_CONFLICT
        assert StudentProfile.all_objects.filter(institution=institution_school).count() == 3

    def test_unlimited_plan_does_not_block(self, head_client, institution_school, owner, plans):
        SubscriptionService.assign_plan(
            institution=institution_school, plan=plans["PREMIUM"], actor_user=owner
        )
        for index in range(3):
            _student(institution_school, f"P{index}")

        response = head_client.post(
            "/api/v1/students/",
            data={"student_id": "P-NEW", "name_en": "Premium Student"},
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_unset_coaching_limit_does_not_block(
        self, api_client, coaching_director, institution_coaching, owner, plans
    ):
        from apps.subscriptions.tests.conftest import auth_client

        SubscriptionService.assign_plan(
            institution=institution_coaching,
            plan=plans["COACHING_CENTER"],
            actor_user=owner,
        )
        client = auth_client(api_client, coaching_director, institution_coaching)
        response = client.post(
            "/api/v1/students/",
            data={"student_id": "C1", "name_en": "Coaching Student"},
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED


def test_check_limit_raises_for_over_cap(db, plans, institution_school, owner):
    from django.db import transaction

    plan = SubscriptionService.create_plan(
        code="TINY",
        name="Tiny",
        institution_type="SCHOOL",
        price_amount=Decimal("1.00"),
        student_limit=0,
    )
    SubscriptionService.assign_plan(institution=institution_school, plan=plan, actor_user=owner)
    with transaction.atomic(), pytest.raises(StudentLimitReached):
        SubscriptionService.check_student_limit(institution_school)
