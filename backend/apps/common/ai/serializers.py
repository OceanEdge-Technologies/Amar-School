"""Serializers and privacy guards for the production AI API (OCE-54)."""

from __future__ import annotations

import re

from rest_framework import serializers

# Only obvious identifiers are blocked here. Names and free-form student
# records cannot be detected reliably, so the contract also tells teachers not
# to submit student data. No prompt or response text is ever persisted/logged.
_PHONE_RE = re.compile(r"(?:\+?88)?0?1[3-9]\d{8}")
_EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
_UUID_RE = re.compile(
    r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-"
    r"[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}\b"
)
_STUDENT_ID_RE = re.compile(r"\bST[-_ ]?\d{3,}\b", re.IGNORECASE)


def _reject_identifiers(value: str, field: str) -> str:
    """Reject obvious phone/email/UUID/student-id values in AI prompts."""
    cleaned = value.strip()
    if _PHONE_RE.search(cleaned) or _EMAIL_RE.search(cleaned) or _UUID_RE.search(cleaned):
        raise serializers.ValidationError(
            {field: "Remove phone numbers, emails or record identifiers from AI prompts."}
        )
    if _STUDENT_ID_RE.search(cleaned):
        raise serializers.ValidationError({field: "Remove student identifiers from AI prompts."})
    return cleaned


class AIQuestionRequestSerializer(serializers.Serializer):
    """Generate MCQ or short-answer questions from a teacher-authored topic."""

    TYPE_MCQ = "mcq"
    TYPE_SHORT_ANSWER = "short_answer"
    TYPE_CHOICES = (TYPE_MCQ, TYPE_SHORT_ANSWER)

    type = serializers.ChoiceField(choices=TYPE_CHOICES, default=TYPE_MCQ)
    topic = serializers.CharField(max_length=200)
    class_level = serializers.CharField(max_length=100)
    count = serializers.IntegerField(min_value=1, max_value=20, default=5)
    difficulty = serializers.ChoiceField(choices=("easy", "medium", "hard"), default="medium")

    def validate_topic(self, value: str) -> str:
        return _reject_identifiers(value, "topic")

    def validate_class_level(self, value: str) -> str:
        return _reject_identifiers(value, "class_level")


class AINoteAnalysisRequestSerializer(serializers.Serializer):
    """Analyze teacher-authored lesson text without student records."""

    note_text = serializers.CharField(max_length=5000)
    subject = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate_note_text(self, value: str) -> str:
        return _reject_identifiers(value, "note_text")

    def validate_subject(self, value: str) -> str:
        return _reject_identifiers(value, "subject") if value else value
