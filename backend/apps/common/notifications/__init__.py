"""Notification and communication provider abstractions."""

from .encoding import calculate_sms_parts, is_gsm7_text
from .factory import get_email_provider, get_push_provider, get_sms_provider
from .interface import BaseEmailProvider, BasePushProvider, BaseSMSProvider, SMSDeliveryResult
from .mock import MockEmailProvider, MockPushProvider, MockSMSProvider
from .models import SMSDeliveryStatus, SMSMessage, SMSPurpose
from .services import SMSService
from .tasks import dispatch_bulk_sms_task, dispatch_sms_task

__all__ = [
    "BaseEmailProvider",
    "BasePushProvider",
    "BaseSMSProvider",
    "MockEmailProvider",
    "MockPushProvider",
    "MockSMSProvider",
    "SMSDeliveryResult",
    "SMSDeliveryStatus",
    "SMSMessage",
    "SMSPurpose",
    "SMSService",
    "calculate_sms_parts",
    "dispatch_bulk_sms_task",
    "dispatch_sms_task",
    "get_email_provider",
    "get_push_provider",
    "get_sms_provider",
    "is_gsm7_text",
]
