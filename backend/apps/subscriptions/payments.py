"""Provider-neutral payment gateway contract (DEC-04 / D04).

No real provider is selected or configured. The mock adapter exists so the
full server-side flow — checkout creation, signed callback verification,
idempotency and subscription activation — is implemented and testable. A real
gateway (bKash, SSLCommerz, Stripe, ...) must implement the same contract and
is an owner decision.
"""

from __future__ import annotations

import hashlib
import hmac
import json
from abc import ABC, abstractmethod
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Any

from django.conf import settings

from .constants import PaymentStatus


class PaymentGatewayError(Exception):
    """Base error for gateway problems."""


class InvalidSignatureError(PaymentGatewayError):
    """Raised when a callback cannot be authenticated."""


class InvalidPayloadError(PaymentGatewayError):
    """Raised when a callback body is malformed."""


@dataclass(frozen=True)
class CheckoutSession:
    reference: str
    checkout_url: str
    provider: str


@dataclass(frozen=True)
class CallbackEvent:
    reference: str
    status: str
    amount: Decimal
    currency: str
    raw: dict[str, Any]


class BasePaymentGateway(ABC):
    name: str = "base"

    @abstractmethod
    def create_checkout(self, *, reference: str, amount: Decimal, currency: str) -> CheckoutSession:
        """Return a hosted checkout session for a pending transaction."""

    @abstractmethod
    def parse_callback(self, *, headers: Any, body: bytes) -> CallbackEvent:
        """Verify the callback signature and return the normalized event."""


class MockPaymentGateway(BasePaymentGateway):
    """Deterministic HMAC-signed adapter for development, staging and tests.

    It never contacts a real payment provider and never moves money. A
    callback is accepted only when it carries a valid HMAC-SHA256 signature
    over the raw body using ``PAYMENT_WEBHOOK_SECRET``.
    """

    name = "mock"
    signature_header = "X-Payment-Signature"

    def _secret(self) -> bytes:
        secret = getattr(settings, "PAYMENT_WEBHOOK_SECRET", "") or ""
        if not secret:
            raise PaymentGatewayError("Payment gateway is not configured.")
        return secret.encode()

    def create_checkout(self, *, reference: str, amount: Decimal, currency: str) -> CheckoutSession:
        base = getattr(settings, "PAYMENT_CHECKOUT_BASE_URL", "https://payments.local/checkout")
        return CheckoutSession(
            reference=reference,
            checkout_url=f"{base.rstrip('/')}/{reference}",
            provider=self.name,
        )

    def sign(self, body: bytes) -> str:
        return hmac.new(self._secret(), body, hashlib.sha256).hexdigest()

    def parse_callback(self, *, headers: Any, body: bytes) -> CallbackEvent:
        supplied = ""
        if headers is not None:
            supplied = headers.get(self.signature_header) or headers.get(
                self.signature_header.lower()
            )
            if not supplied and hasattr(headers, "get"):
                supplied = headers.get(self.signature_header.upper(), "")

        expected = self.sign(body)
        if not supplied or not hmac.compare_digest(str(supplied), expected):
            raise InvalidSignatureError("Invalid payment callback signature.")

        try:
            payload = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise InvalidPayloadError("Invalid payment callback payload.") from exc

        if not isinstance(payload, dict):
            raise InvalidPayloadError("Invalid payment callback payload.")

        reference = str(payload.get("reference") or "").strip()
        status = str(payload.get("status") or "").strip().upper()
        if not reference or status not in PaymentStatus.values:
            raise InvalidPayloadError("Missing reference or unsupported status.")

        try:
            amount = Decimal(str(payload.get("amount")))
        except (InvalidOperation, TypeError) as exc:
            raise InvalidPayloadError("Invalid payment amount.") from exc

        currency = str(payload.get("currency") or "").strip().upper()
        if not currency:
            raise InvalidPayloadError("Missing payment currency.")

        return CallbackEvent(
            reference=reference,
            status=status,
            amount=amount,
            currency=currency,
            raw=payload,
        )


def get_payment_gateway() -> BasePaymentGateway:
    """Return the configured gateway. Only the mock adapter exists today."""
    backend = (getattr(settings, "PAYMENT_GATEWAY", "") or "mock").lower()
    if backend == "mock":
        return MockPaymentGateway()
    raise PaymentGatewayError(f"Unsupported payment gateway: {backend}")
