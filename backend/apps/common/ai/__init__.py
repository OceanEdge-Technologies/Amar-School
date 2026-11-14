"""AI provider abstractions and deterministic Bangla mocks."""

from .factory import get_ai_provider
from .interface import (
    BaseAIProvider,
    NoteAnalysisResult,
    QuestionGenerationResult,
    QuestionItem,
)

__all__ = [
    "BaseAIProvider",
    "NoteAnalysisResult",
    "QuestionGenerationResult",
    "QuestionItem",
    "get_ai_provider",
]
