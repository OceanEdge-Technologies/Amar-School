"""Entitlement-gated, tenant-safe AI service layer (OCE-54)."""

from __future__ import annotations

from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import PermissionDenied

from apps.institutions.models import Institution
from apps.subscriptions.exceptions import EntitlementRequired
from apps.users.models import User
from apps.users.permissions import (
    PermissionKey,
    PlanEntitlement,
    has_institution_permission,
    has_plan_entitlement,
)

from .factory import get_ai_provider
from .interface import (
    NoteAnalysisResult,
    QuestionGenerationResult,
    ShortAnswerGenerationResult,
)


class AIServiceError(Exception):
    """Raised when the AI provider fails or returns malformed output.

    Messages are deliberately generic so provider errors and user-supplied
    content never reach clients or logs.
    """


class AIService:
    """Authorize and validate AI operations against the active provider."""

    @classmethod
    def generate_questions(
        cls,
        *,
        institution: Institution,
        user: User,
        topic: str,
        class_level: str,
        count: int = 5,
        difficulty: str = "medium",
    ) -> QuestionGenerationResult:
        """Generate questions for a teacher with AI tools access."""
        cls._authorize(institution=institution, user=user)

        clean_topic = cls._require_text(topic, "topic")
        clean_class_level = cls._require_text(class_level, "class_level")
        if not isinstance(count, int) or isinstance(count, bool) or count < 1:
            raise ValidationError({"count": _("Count must be at least 1.")})

        try:
            provider = get_ai_provider()
            result = provider.generate_questions(
                topic=clean_topic,
                class_level=clean_class_level,
                count=count,
                difficulty=difficulty,
            )
        except Exception:
            raise AIServiceError("AI question generation failed.") from None

        if not getattr(result, "success", False):
            raise AIServiceError("AI question generation failed.")

        cls._validate_questions(result)
        return result

    @classmethod
    def generate_short_answers(
        cls,
        *,
        institution: Institution,
        user: User,
        topic: str,
        class_level: str,
        count: int = 5,
        difficulty: str = "medium",
    ) -> ShortAnswerGenerationResult:
        """Generate short-answer questions for a teacher with AI tools access."""
        cls._authorize(institution=institution, user=user)

        clean_topic = cls._require_text(topic, "topic")
        clean_class_level = cls._require_text(class_level, "class_level")
        if not isinstance(count, int) or isinstance(count, bool) or count < 1:
            raise ValidationError({"count": _("Count must be at least 1.")})

        try:
            provider = get_ai_provider()
            result = provider.generate_short_answers(
                topic=clean_topic,
                class_level=clean_class_level,
                count=count,
                difficulty=difficulty,
            )
        except Exception:
            raise AIServiceError("AI short-answer generation failed.") from None

        if not getattr(result, "success", False):
            raise AIServiceError("AI short-answer generation failed.")

        cls._validate_short_answers(result)
        return result

    @classmethod
    def analyze_note(
        cls,
        *,
        institution: Institution,
        user: User,
        note_text: str,
        subject: str | None = None,
    ) -> NoteAnalysisResult:
        """Analyze a lesson note for a teacher with AI tools access."""
        cls._authorize(institution=institution, user=user)

        clean_note_text = cls._require_text(note_text, "note_text")

        try:
            provider = get_ai_provider()
            result = provider.analyze_note(
                note_text=clean_note_text,
                subject=subject,
            )
        except Exception:
            raise AIServiceError("AI note analysis failed.") from None

        if not getattr(result, "success", False):
            raise AIServiceError("AI note analysis failed.")

        cls._validate_note_analysis(result)
        return result

    @staticmethod
    def _require_text(value: str, field: str) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValidationError({field: _("This field is required.")})
        return value.strip()

    @staticmethod
    def _authorize(*, institution: Institution, user: User) -> None:
        if not has_institution_permission(
            user,
            PermissionKey.AI_TOOLS_USE,
            institution,
            check_entitlement=False,
        ):
            raise PermissionDenied("You do not have permission to use AI tools.")
        if not has_plan_entitlement(institution, PlanEntitlement.AI_TOOLS):
            raise EntitlementRequired(PlanEntitlement.AI_TOOLS.value)

    @staticmethod
    def _validate_questions(result: QuestionGenerationResult) -> None:
        questions = getattr(result, "questions", None)
        if not isinstance(questions, list | tuple) or not questions:
            raise AIServiceError("AI provider returned an invalid question set.")

        for question in questions:
            question_text = getattr(question, "question_text", None)
            if not isinstance(question_text, str) or not question_text.strip():
                raise AIServiceError("AI provider returned an invalid question set.")

            options = getattr(question, "options", None)
            if not isinstance(options, list | tuple) or len(options) < 2:
                raise AIServiceError("AI provider returned an invalid question set.")
            if any(not isinstance(option, str) or not option.strip() for option in options):
                raise AIServiceError("AI provider returned an invalid question set.")

            correct_option_index = getattr(question, "correct_option_index", None)
            if (
                not isinstance(correct_option_index, int)
                or isinstance(correct_option_index, bool)
                or not 0 <= correct_option_index < len(options)
            ):
                raise AIServiceError("AI provider returned an invalid question set.")

    @staticmethod
    def _validate_short_answers(result: ShortAnswerGenerationResult) -> None:
        questions = getattr(result, "questions", None)
        if not isinstance(questions, list | tuple) or not questions:
            raise AIServiceError("AI provider returned an invalid short-answer set.")

        for question in questions:
            question_text = getattr(question, "question_text", None)
            if not isinstance(question_text, str) or not question_text.strip():
                raise AIServiceError("AI provider returned an invalid short-answer set.")

            expected_answer = getattr(question, "expected_answer", None)
            if not isinstance(expected_answer, str) or not expected_answer.strip():
                raise AIServiceError("AI provider returned an invalid short-answer set.")

    @staticmethod
    def _validate_note_analysis(result: NoteAnalysisResult) -> None:
        summary = getattr(result, "summary", None)
        if not isinstance(summary, str) or not summary.strip():
            raise AIServiceError("AI provider returned an invalid note analysis.")

        key_concepts = getattr(result, "key_concepts", None)
        if not isinstance(key_concepts, list | tuple):
            raise AIServiceError("AI provider returned an invalid note analysis.")
        if any(not isinstance(concept, str) or not concept.strip() for concept in key_concepts):
            raise AIServiceError("AI provider returned an invalid note analysis.")
