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

    def __bool__(self) -> bool:
        return self.success


@dataclass
class EmailDeliveryResult:
    """Standardized result returned by all email provider implementations."""

    success: bool
    message_id: str
    status: str  # 'DELIVERED', 'FAILED', 'QUEUED'
    provider: str
    raw_response: dict[str, Any] = field(default_factory=dict)
    error_message: str | None = None
    error_code: str | None = None

    def __bool__(self) -> bool:
        return self.success


@dataclass
class PushDeliveryResult:
    """Standardized result returned by all push provider implementations."""

    success: bool
    message_id: str
    status: str  # 'DELIVERED', 'FAILED', 'PARTIAL'
    provider: str
    delivered_count: int = 0
    failed_count: int = 0
    failed_tokens: list[str] = field(default_factory=list)
    raw_response: dict[str, Any] = field(default_factory=dict)
    error_message: str | None = None
    error_code: str | None = None

    def __bool__(self) -> bool:
        return self.success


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
        institution_id: int | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> EmailDeliveryResult:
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
        institution_id: int | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> PushDeliveryResult:
        """Send push notifications to target device tokens."""
        pass
