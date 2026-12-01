"""Factory functions returning configured notification providers."""

from django.conf import settings

from .bulksmsbd import BulkSMSBDProvider
from .interface import BaseEmailProvider, BasePushProvider, BaseSMSProvider
from .mock import MockEmailProvider, MockPushProvider, MockSMSProvider
from .muthosms import MuthoSMSProvider
from .smtp import SMTPEmailProvider


def get_sms_provider() -> BaseSMSProvider:
    """Return the configured SMS provider without exposing provider configuration."""
    backend = (getattr(settings, "SMS_BACKEND", "") or "").lower()
    provider_type = (getattr(settings, "SMS_PROVIDER_TYPE", "") or "").lower()
    if backend == "bulksmsbd" or provider_type == "bulksmsbd":
        return BulkSMSBDProvider()
    if backend == "muthosms" or provider_type == "muthosms":
        return MuthoSMSProvider()
    return MockSMSProvider()


def get_email_provider() -> BaseEmailProvider:
    """Return the configured email provider."""
    backend = (getattr(settings, "EMAIL_BACKEND_TYPE", "") or "").lower()
    if backend in {"smtp", "brevo"}:
        return SMTPEmailProvider()
    return MockEmailProvider()


def get_push_provider() -> BasePushProvider:
    """Return active Push provider."""
    return MockPushProvider()
