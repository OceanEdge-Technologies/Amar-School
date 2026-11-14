"""Factory functions returning configured notification providers."""

from django.conf import settings

from .interface import BaseEmailProvider, BasePushProvider, BaseSMSProvider
from .mock import MockEmailProvider, MockPushProvider, MockSMSProvider


def get_sms_provider() -> BaseSMSProvider:
    """Return active SMS provider."""
    # Future production providers (e.g. 'sslwireless', 'bulksms') plug in here
    return MockSMSProvider()


def get_email_provider() -> BaseEmailProvider:
    """Return active Email provider."""
    return MockEmailProvider()


def get_push_provider() -> BasePushProvider:
    """Return active Push provider."""
    return MockPushProvider()
