"""Abstract interfaces and schemas for AI capabilities (FR-041, FR-042)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class QuestionItem:
    """Represents a generated multiple-choice or short question in Bangla."""

    id: int
    question_text: str
    options: List[str]  # e.g., ['ক', 'খ', 'গ', 'ঘ']
    correct_option_index: int  # 0 to 3
    explanation: str
    difficulty: str  # 'easy', 'medium', 'hard'


@dataclass
class QuestionGenerationResult:
    """Standardized response from AI question generation."""

    success: bool
    topic: str
    class_level: str
    questions: List[QuestionItem] = field(default_factory=list)
    provider: str = "mock"
    error_message: Optional[str] = None


@dataclass
class NoteAnalysisResult:
    """Standardized response from AI note analysis and summarization."""

    success: bool
    summary: str
    key_concepts: List[str] = field(default_factory=list)
    suggested_questions: List[str] = field(default_factory=list)
    provider: str = "mock"
    error_message: Optional[str] = None


class BaseAIProvider(ABC):
    """Abstract interface defining required AI functionalities for teachers."""

    @abstractmethod
    def generate_questions(
        self,
        topic: str,
        class_level: str,
        count: int = 5,
        difficulty: str = "medium",
    ) -> QuestionGenerationResult:
        """Generate academic questions based on topic and class level in Bangla."""
        pass

    @abstractmethod
    def analyze_note(
        self,
        note_text: str,
        subject: Optional[str] = None,
    ) -> NoteAnalysisResult:
        """Extract structured summary, key concepts, and questions from lesson notes."""
        pass
