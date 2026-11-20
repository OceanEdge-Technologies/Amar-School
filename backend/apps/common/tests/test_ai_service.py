"""Tests for the entitlement-gated AI service layer (OCE-54)."""

from unittest.mock import patch

import pytest
from django.core.exceptions import ValidationError
from rest_framework.exceptions import PermissionDenied

from apps.common.ai.interface import (
    QuestionGenerationResult,
    QuestionItem,
    ShortAnswerGenerationResult,
    ShortAnswerItem,
)
from apps.common.ai.service import AIService, AIServiceError
from apps.institutions.context import clear_current_tenant
from apps.institutions.models import Institution, InstitutionType
from apps.subscriptions.exceptions import EntitlementRequired
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole


@pytest.fixture(autouse=True)
def reset_tenant_context():
    clear_current_tenant()
    yield
    clear_current_tenant()


def _make_institution(*, code: str, plan: str) -> Institution:
    return Institution.objects.create(
        name=f"Institution {code}",
        code=code,
        institution_type=InstitutionType.SCHOOL,
        settings={"plan": plan},
    )


def _make_member(*, phone_number: str, institution: Institution, role: str) -> User:
    user = User.objects.create_user(
        phone_number=phone_number,
        pin="5829",
        name=f"{role} user",
    )
    InstitutionMembership.all_objects.create(
        institution=institution,
        user=user,
        role=role,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def basic_institution(db):
    return _make_institution(code="ai-basic", plan="BASIC")


@pytest.fixture
def premium_institution(db):
    return _make_institution(code="ai-premium", plan="PREMIUM")


@pytest.fixture
def basic_teacher(db, basic_institution):
    return _make_member(
        phone_number="01720000001",
        institution=basic_institution,
        role=UserRole.TEACHER,
    )


@pytest.fixture
def premium_teacher(db, premium_institution):
    return _make_member(
        phone_number="01720000002",
        institution=premium_institution,
        role=UserRole.TEACHER,
    )


@pytest.fixture
def premium_authorized_staff(db, premium_institution):
    return _make_member(
        phone_number="01720000003",
        institution=premium_institution,
        role=UserRole.AUTHORIZED_STAFF,
    )


def test_basic_plan_teacher_requires_ai_tools_entitlement(basic_institution, basic_teacher):
    with pytest.raises(EntitlementRequired) as exc_info:
        AIService.generate_questions(
            institution=basic_institution,
            user=basic_teacher,
            topic="পীথাগোরাসের উপপাদ্য",
            class_level="অষ্টম শ্রেণি",
        )

    payload = exc_info.value.detail
    assert payload["error"]["code"] == "ENTITLEMENT_REQUIRED"
    assert payload["error"]["details"] == {"required_entitlement": "ai_tools"}


def test_premium_plan_teacher_generates_questions(premium_institution, premium_teacher):
    result = AIService.generate_questions(
        institution=premium_institution,
        user=premium_teacher,
        topic="পীথাগোরাসের উপপাদ্য",
        class_level="অষ্টম শ্রেণি",
        count=3,
    )

    assert result.success is True
    assert result.provider == "mock"
    assert len(result.questions) == 3
    for question in result.questions:
        assert question.question_text.strip()
        assert len(question.options) >= 2
        assert 0 <= question.correct_option_index < len(question.options)


def test_unauthorized_role_is_denied(premium_institution, premium_authorized_staff):
    with pytest.raises(PermissionDenied):
        AIService.analyze_note(
            institution=premium_institution,
            user=premium_authorized_staff,
            note_text="সালোকসংশ্লেষণ হলো উদ্ভিদের খাদ্য তৈরির প্রক্রিয়া।",
        )


def test_provider_exception_is_wrapped_without_content(premium_institution, premium_teacher):
    secret_topic = "SECRET_TOPIC_CONTENT"

    class ExplodingProvider:
        def generate_questions(self, **kwargs):
            raise RuntimeError(f"upstream failed for {secret_topic}")

    with patch(
        "apps.common.ai.service.get_ai_provider",
        return_value=ExplodingProvider(),
    ):
        with pytest.raises(AIServiceError) as exc_info:
            AIService.generate_questions(
                institution=premium_institution,
                user=premium_teacher,
                topic=secret_topic,
                class_level="নবম শ্রেণি",
            )

    assert secret_topic not in str(exc_info.value)


def test_malformed_provider_result_is_rejected(premium_institution, premium_teacher):
    malformed = QuestionGenerationResult(
        success=True,
        topic="ত্রিকোণমিতি",
        class_level="নবম শ্রেণি",
        questions=[
            QuestionItem(
                id=1,
                question_text="প্রশ্ন",
                options=["ক", "খ"],
                correct_option_index=9,
                explanation="ব্যাখ্যা",
                difficulty="medium",
            )
        ],
    )

    class MalformedProvider:
        def generate_questions(self, **kwargs):
            return malformed

    with patch(
        "apps.common.ai.service.get_ai_provider",
        return_value=MalformedProvider(),
    ):
        with pytest.raises(AIServiceError):
            AIService.generate_questions(
                institution=premium_institution,
                user=premium_teacher,
                topic="ত্রিকোণমিতি",
                class_level="নবম শ্রেণি",
            )


def test_premium_plan_teacher_generates_short_answers(premium_institution, premium_teacher):
    result = AIService.generate_short_answers(
        institution=premium_institution,
        user=premium_teacher,
        topic="পীথাগোরাসের উপপাদ্য",
        class_level="অষ্টম শ্রেণি",
        count=3,
    )

    assert result.success is True
    assert result.provider == "mock"
    assert len(result.questions) == 3
    for question in result.questions:
        assert question.question_text.strip()
        assert question.expected_answer.strip()


def test_basic_plan_teacher_requires_short_answer_entitlement(basic_institution, basic_teacher):
    with pytest.raises(EntitlementRequired) as exc_info:
        AIService.generate_short_answers(
            institution=basic_institution,
            user=basic_teacher,
            topic="পীথাগোরাসের উপপাদ্য",
            class_level="অষ্টম শ্রেণি",
        )

    payload = exc_info.value.detail
    assert payload["error"]["code"] == "ENTITLEMENT_REQUIRED"
    assert payload["error"]["details"] == {"required_entitlement": "ai_tools"}


def test_short_answer_authorization_precedes_input_validation(basic_institution, basic_teacher):
    with pytest.raises(EntitlementRequired):
        AIService.generate_short_answers(
            institution=basic_institution,
            user=basic_teacher,
            topic="   ",
            class_level="",
            count=0,
        )


def test_authorized_staff_cannot_generate_short_answers(
    premium_institution, premium_authorized_staff
):
    with pytest.raises(PermissionDenied):
        AIService.generate_short_answers(
            institution=premium_institution,
            user=premium_authorized_staff,
            topic="পীথাগোরাসের উপপাদ্য",
            class_level="অষ্টম শ্রেণি",
        )


def test_short_answer_provider_exception_is_wrapped_without_content(
    premium_institution, premium_teacher
):
    secret_topic = "SECRET_SHORT_ANSWER_TOPIC"

    class ExplodingProvider:
        def generate_short_answers(self, **kwargs):
            raise RuntimeError(f"upstream failed for {secret_topic}")

    with patch(
        "apps.common.ai.service.get_ai_provider",
        return_value=ExplodingProvider(),
    ):
        with pytest.raises(AIServiceError) as exc_info:
            AIService.generate_short_answers(
                institution=premium_institution,
                user=premium_teacher,
                topic=secret_topic,
                class_level="নবম শ্রেণি",
            )

    assert secret_topic not in str(exc_info.value)


def test_malformed_short_answer_result_is_rejected(premium_institution, premium_teacher):
    malformed = ShortAnswerGenerationResult(
        success=True,
        topic="ত্রিকোণমিতি",
        class_level="নবম শ্রেণি",
        questions=[
            ShortAnswerItem(
                question_text="প্রশ্ন",
                expected_answer="   ",
                explanation="ব্যাখ্যা",
                difficulty="medium",
            )
        ],
    )

    class MalformedProvider:
        def generate_short_answers(self, **kwargs):
            return malformed

    with patch(
        "apps.common.ai.service.get_ai_provider",
        return_value=MalformedProvider(),
    ):
        with pytest.raises(AIServiceError) as exc_info:
            AIService.generate_short_answers(
                institution=premium_institution,
                user=premium_teacher,
                topic="ত্রিকোণমিতি",
                class_level="নবম শ্রেণি",
            )

    assert "প্রশ্ন" not in str(exc_info.value)


@pytest.mark.parametrize(
    ("topic", "class_level", "count"),
    [
        ("   ", "নবম শ্রেণি", 5),
        ("ত্রিকোণমিতি", "", 5),
        ("ত্রিকোণমিতি", "নবম শ্রেণি", 0),
    ],
)
def test_short_answer_empty_inputs_are_rejected(
    premium_institution, premium_teacher, topic, class_level, count
):
    with pytest.raises(ValidationError):
        AIService.generate_short_answers(
            institution=premium_institution,
            user=premium_teacher,
            topic=topic,
            class_level=class_level,
            count=count,
        )


def test_empty_inputs_are_rejected(premium_institution, premium_teacher):
    with pytest.raises(ValidationError):
        AIService.generate_questions(
            institution=premium_institution,
            user=premium_teacher,
            topic="   ",
            class_level="নবম শ্রেণি",
        )

    with pytest.raises(ValidationError):
        AIService.generate_questions(
            institution=premium_institution,
            user=premium_teacher,
            topic="ত্রিকোণমিতি",
            class_level="",
        )

    with pytest.raises(ValidationError):
        AIService.generate_questions(
            institution=premium_institution,
            user=premium_teacher,
            topic="ত্রিকোণমিতি",
            class_level="নবম শ্রেণি",
            count=0,
        )

    with pytest.raises(ValidationError):
        AIService.analyze_note(
            institution=premium_institution,
            user=premium_teacher,
            note_text="  ",
        )


def test_cross_tenant_ai_calls_are_denied(premium_institution, basic_teacher):
    """A member of another institution cannot invoke AI against this tenant."""
    with pytest.raises(PermissionDenied):
        AIService.generate_questions(
            institution=premium_institution,
            user=basic_teacher,
            topic="গণিত",
            class_level="নবম শ্রেণি",
        )
    with pytest.raises(PermissionDenied):
        AIService.generate_short_answers(
            institution=premium_institution,
            user=basic_teacher,
            topic="গণিত",
            class_level="নবম শ্রেণি",
        )
    with pytest.raises(PermissionDenied):
        AIService.analyze_note(
            institution=premium_institution,
            user=basic_teacher,
            note_text="পাঠের নোট",
        )
