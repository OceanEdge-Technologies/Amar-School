"""Notification and communication provider abstractions (SMS, Push, Email, In-App)."""

from .encoding import calculate_sms_parts, is_gsm7_text
from .factory import get_email_provider, get_push_provider, get_sms_provider
from .interface import (
    BaseEmailProvider,
    BasePushProvider,
    BaseSMSProvider,
    EmailDeliveryResult,
    PushDeliveryResult,
    SMSDeliveryResult,
)
from .mock import MockEmailProvider, MockPushProvider, MockSMSProvider
from .models import (
    DeliveryStatus,
    DevicePlatform,
    DeviceToken,
    InAppNotification,
    NotificationCategory,
    NotificationChannel,
    NotificationDelivery,
    NotificationPriority,
    SMSDeliveryStatus,
    SMSMessage,
    SMSPurpose,
)
from .services import NotificationService, SMSService
from .tasks import (
    dispatch_bulk_sms_task,
    dispatch_email_task,
    dispatch_push_task,
    dispatch_sms_task,
)

__all__ = [
    "BaseEmailProvider",
    "BasePushProvider",
    "BaseSMSProvider",
    "DeliveryStatus",
    "DevicePlatform",
    "DeviceToken",
    "EmailDeliveryResult",
    "InAppNotification",
    "MockEmailProvider",
    "MockPushProvider",
    "MockSMSProvider",
    "NotificationCategory",
    "NotificationChannel",
    "NotificationDelivery",
    "NotificationPriority",
    "NotificationService",
    "PushDeliveryResult",
    "SMSDeliveryResult",
    "SMSDeliveryStatus",
    "SMSMessage",
    "SMSPurpose",
    "SMSService",
    "calculate_sms_parts",
    "dispatch_bulk_sms_task",
    "dispatch_email_task",
    "dispatch_push_task",
    "dispatch_sms_task",
    "get_email_provider",
    "get_push_provider",
    "get_sms_provider",
    "is_gsm7_text",
]
