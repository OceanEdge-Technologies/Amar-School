"""API tests for production AI tools (OCE-54)."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from rest_framework.test import APIClient

from apps.common.ai.service import AIServiceError
from apps.common.audit.models import AuditEvent
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole
from apps.users.tokens import create_access_token


def _institution(*, code: str, plan: str) -> Institution:
    return Institution.objects.create(
        name=f"Institution {code}",
        code=code,
        institution_type=InstitutionType.SCHOOL,
        settings={"plan": plan},
    )


def _member(*, phone: str, institution: Institution, role: str) -> User:
    user = User.objects.create_user(phone_number=phone, pin="5829", name=f"{role} user")
    InstitutionMembership.all_objects.create(
        institution=institution,
        user=user,
        role=role,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def premium(db):
    return _institution(code="ai-api-premium", plan="PREMIUM")


@pytest.fixture
def basic(db):
    return _institution(code="ai-api-basic", plan="BASIC")


@pytest.fixture
def premium_teacher(premium):
    return _member(phone="01721000001", institution=premium, role=UserRole.TEACHER)


@pytest.fixture
def basic_teacher(basic):
    return _member(phone="01721000002", institution=basic, role=UserRole.TEACHER)


@pytest.fixture
def premium_staff(premium):
    return _member(phone="01721000003", institution=premium, role=UserRole.AUTHORIZED_STAFF)


def _client(user: User, institution: Institution) -> APIClient:
    client = APIClient()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {create_access_token(user)}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client


def _questions_payload(**overrides):
    payload = {
        "type": "mcq",
        "topic": "পীথাগোরাসের উপপাদ্য",
        "class_level": "অষ্টম শ্রেণি",
        "count": 3,
        "difficulty": "medium",
    }
    payload.update(overrides)
    return payload


@pytest.mark.django_db
def test_premium_teacher_generates_questions_with_audit(premium, premium_teacher):
    client = _client(premium_teacher, premium)

    response = client.post("/api/v1/ai/questions/", _questions_payload(), format="json")

    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["type"] == "mcq"
    assert len(body["questions"]) == 3
    event = AuditEvent.all_objects.filter(
        action_code="ai.questions.generated", institution=premium
    ).latest("occurred_at")
    assert event.actor_user_id == premium_teacher.id
    assert event.metadata["tool"] == "mcq"
    assert event.metadata["count"] == 3
    assert "পীথাগোরাসের উপপাদ্য" not in str(event.metadata)


@pytest.mark.django_db
def test_premium_teacher_generates_short_answers(premium, premium_teacher):
    client = _client(premium_teacher, premium)
    response = client.post(
        "/api/v1/ai/questions/",
        _questions_payload(type="short_answer", count=2),
        format="json",
    )
    assert response.status_code == 200
    body = response.json()
    assert body["type"] == "short_answer"
    assert len(body["questions"]) == 2
    assert body["questions"][0]["expected_answer"]
    assert AuditEvent.all_objects.filter(action_code="ai.short_answers.generated").exists()


@pytest.mark.django_db
def test_premium_teacher_analyzes_note_with_audit(premium, premium_teacher):
    client = _client(premium_teacher, premium)
    response = client.post(
        "/api/v1/ai/notes/analyze/",
        {"note_text": "সালোকসংশ্লেষণ হলো উদ্ভিদের খাদ্য তৈরির প্রক্রিয়া।", "subject": "বিজ্ঞান"},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["summary"]
    event = AuditEvent.all_objects.filter(
        action_code="ai.note_analyzed", institution=premium
    ).latest("occurred_at")
    assert event.metadata["tool"] == "note_analysis"
    assert "সালোকসংশ্লেষণ" not in str(event.metadata)


@pytest.mark.django_db
def test_institution_mirror_route_works(premium, premium_teacher):
    client = _client(premium_teacher, premium)
    response = client.post(
        f"/api/v1/institutions/{premium.id}/ai/questions/",
        _questions_payload(),
        format="json",
    )
    assert response.status_code == 200


@pytest.mark.django_db
def test_basic_plan_is_denied_and_audited(basic, basic_teacher):
    client = _client(basic_teacher, basic)
    response = client.post("/api/v1/ai/questions/", _questions_payload(), format="json")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "ENTITLEMENT_REQUIRED"
    assert AuditEvent.all_objects.filter(
        action_code="ai.entitlement_denied", institution=basic
    ).exists()


@pytest.mark.django_db
def test_authorized_staff_role_is_denied_and_audited(premium, premium_staff):
    client = _client(premium_staff, premium)
    response = client.post("/api/v1/ai/questions/", _questions_payload(), format="json")
    assert response.status_code == 403
    assert AuditEvent.all_objects.filter(
        action_code="ai.request.failed", institution=premium
    ).exists()


@pytest.mark.django_db
def test_cross_tenant_ai_call_is_denied(premium, basic_teacher):
    client = _client(basic_teacher, premium)
    response = client.post("/api/v1/ai/questions/", _questions_payload(), format="json")
    assert response.status_code == 403


@pytest.mark.django_db
def test_prompt_identifiers_are_rejected(premium, premium_teacher):
    client = _client(premium_teacher, premium)
    response = client.post(
        "/api/v1/ai/questions/",
        _questions_payload(topic="Call 01712345678 for the lesson"),
        format="json",
    )
    assert response.status_code == 400
    assert not AuditEvent.all_objects.filter(action_code="ai.questions.generated").exists()


@pytest.mark.django_db
def test_provider_failure_returns_safe_503_and_audit(premium, premium_teacher):
    client = _client(premium_teacher, premium)
    with patch(
        "apps.common.ai.service.get_ai_provider",
        side_effect=AIServiceError("AI question generation failed."),
    ):
        response = client.post("/api/v1/ai/questions/", _questions_payload(), format="json")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "AI_PROVIDER_UNAVAILABLE"
    event = AuditEvent.all_objects.filter(action_code="ai.request.failed").latest("occurred_at")
    assert event.metadata["error_code"] == "AI_PROVIDER_UNAVAILABLE"


@pytest.mark.django_db
def test_anonymous_ai_call_is_rejected(premium):
    response = APIClient().post("/api/v1/ai/questions/", _questions_payload(), format="json")
    assert response.status_code == 401
