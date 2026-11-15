"""Notification provider interfaces (SMS, Email, Push)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass
class SMSDeliveryResult:
    """Standardized result returned by all SMS provider implementations."""

    success: bool
    message_id: str
    status: str  # 'DELIVERED', 'QUEUED', 'FAILED', 'REJECTED'
    provider: str
    raw_response: dict[str, Any] = field(default_factory=dict)
    error_message: str | None = None
    error_code: str | None = None
    parts_count: int = 1
    cost_estimate: float | None = None


class BaseSMSProvider(ABC):
    """Abstract interface for Bangladesh telco and SMS aggregator integrations."""

    @abstractmethod
    def send_sms(
        self,
        recipient: str,
        message_text: str,
        institution_id: int | None = None,
        sender_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> SMSDeliveryResult:
        """Send a single SMS message."""
        pass

    @abstractmethod
    def send_bulk_sms(
        self,
        recipients: list[str],
        message_text: str,
        institution_id: int | None = None,
        sender_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> list[SMSDeliveryResult]:
        """Send a message to multiple recipients in a batch."""
        pass


class BaseEmailProvider(ABC):
    """Abstract interface for email delivery."""

    @abstractmethod
    def send_email(
        self,
        to_email: str,
        subject: str,
        body: str,
        html_body: str | None = None,
    ) -> bool:
        """Send an email."""
        pass


class BasePushProvider(ABC):
    """Abstract interface for push notification delivery."""

    @abstractmethod
    def send_push(
        self,
        device_tokens: list[str],
        title: str,
        body: str,
        data: dict[str, Any] | None = None,
    ) -> bool:
        """Send push notifications to target device tokens."""
        pass
