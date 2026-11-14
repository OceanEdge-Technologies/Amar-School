"""Notification provider interfaces (SMS, Email, Push)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class SMSDeliveryResult:
    """Standardized result returned by all SMS provider implementations."""

    success: bool
    message_id: str
    status: str  # 'DELIVERED', 'QUEUED', 'FAILED'
    provider: str
    raw_response: Dict[str, Any] = field(default_factory=dict)
    error_message: Optional[str] = None


class BaseSMSProvider(ABC):
    """Abstract interface for Bangladesh telco and SMS aggregator integrations."""

    @abstractmethod
    def send_sms(
        self,
        recipient: str,
        message_text: str,
        institution_id: int,
        sender_id: Optional[str] = None,
    ) -> SMSDeliveryResult:
        """Send a single SMS message."""
        pass

    @abstractmethod
    def send_bulk_sms(
        self,
        recipients: List[str],
        message_text: str,
        institution_id: int,
        sender_id: Optional[str] = None,
    ) -> List[SMSDeliveryResult]:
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
        html_body: Optional[str] = None,
    ) -> bool:
        """Send an email."""
        pass


class BasePushProvider(ABC):
    """Abstract interface for push notification delivery."""

    @abstractmethod
    def send_push(
        self,
        device_tokens: List[str],
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
    ) -> bool:
        """Send push notifications to target device tokens."""
        pass
