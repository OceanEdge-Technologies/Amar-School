"""Factory function for retrieving configured AI provider."""

from django.conf import settings

from .interface import BaseAIProvider
from .mock import DeterministicBanglaMockAIProvider


def get_ai_provider() -> BaseAIProvider:
    """Return active AI provider."""
    # Future production providers (e.g. Google Gemini API, OpenAI) plug in here
    return DeterministicBanglaMockAIProvider()
