"""Provider-neutral payment gateway contract (DEC-04 / D04).

No real provider is selected or configured. The mock adapter exists so the
full server-side flow — checkout creation, signed callback verification,
idempotency and subscription activation — is implemented and testable. A real
gateway (bKash, SSLCommerz, Stripe, ...) must implement the same contract and
is an owner decision.
"""

from __future__ import annotations

import base64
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
    def create_checkout(
        self,
        *,
        reference: str,
        amount: Decimal,
        currency: str,
        metadata: dict[str, Any] | None = None,
    ) -> CheckoutSession:
        """Return a hosted checkout session for a pending transaction."""

    def parse_callback(self, *, headers: Any, body: bytes) -> CallbackEvent:
        """Verify a webhook/callback body (gateways that push events)."""
        raise PaymentGatewayError("This gateway does not accept pushed callbacks.")

    def verify_transaction(self, reference: str) -> CallbackEvent:
        """Server-side verification (gateways that redirect the browser back)."""
        raise PaymentGatewayError("This gateway does not support verification.")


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

    def create_checkout(
        self,
        *,
        reference: str,
        amount: Decimal,
        currency: str,
        metadata: dict[str, Any] | None = None,
    ) -> CheckoutSession:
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


class EPSPaymentGateway(BasePaymentGateway):
    """Easy Payment System (EPS) hosted checkout, per Merchant API V5.

    Flow:
      1. POST /v1/Auth/GetToken               (x-hash over userName)
      2. POST /v1/EPSEngine/InitializeEPS     (Bearer token, x-hash over merchantTransactionId)
      3. GET  /v1/EPSEngine/CheckMerchantTransactionStatus  (server-side verification)

    Never trust the browser return parameters; the status API is authoritative.
    """

    name = "eps"
    token_path = "/v1/Auth/GetToken"
    init_path = "/v1/EPSEngine/InitializeEPS"
    verify_path = "/v1/EPSEngine/CheckMerchantTransactionStatus"
    timeout = 20

    def _cfg(self, key: str) -> str:
        value = getattr(settings, key, "") or ""
        if not value:
            raise PaymentGatewayError(f"{key} is not configured.")
        return value

    def _base(self) -> str:
        return (getattr(settings, "EPS_API_BASE", "") or "https://pgapi.eps.com.bd").rstrip("/")

    def _hash(self, data: str) -> str:
        key = self._cfg("EPS_HASH_KEY").encode("utf-8")
        digest = hmac.new(key, data.encode("utf-8"), hashlib.sha512).digest()
        return base64.b64encode(digest).decode("ascii")

    def _token(self) -> str:
        import requests

        payload = {"userName": self._cfg("EPS_USERNAME"), "password": self._cfg("EPS_PASSWORD")}
        try:
            response = requests.post(
                f"{self._base()}{self.token_path}",
                json=payload,
                headers={"x-hash": self._hash(payload["userName"]), "Accept": "application/json"},
                timeout=self.timeout,
            )
            response.raise_for_status()
            data = response.json()
        except requests.RequestException as exc:
            raise PaymentGatewayError("EPS token request failed.") from exc
        except ValueError as exc:
            raise PaymentGatewayError("EPS token response was invalid.") from exc

        token = (data or {}).get("token")
        if not token:
            raise PaymentGatewayError("EPS did not return an access token.")
        return token

    def create_checkout(
        self,
        *,
        reference: str,
        amount: Decimal,
        currency: str,
        metadata: dict[str, Any] | None = None,
    ) -> CheckoutSession:
        import requests

        meta = metadata or {}
        token = self._token()
        app_base = (getattr(settings, "APP_BASE_URL", "") or "http://localhost:3000").rstrip("/")
        return_url = f"{app_base}/api/v1/subscriptions/payments/eps/return/"
        body = {
            "merchantId": self._cfg("EPS_MERCHANT_ID"),
            "storeId": self._cfg("EPS_STORE_ID"),
            "CustomerOrderId": meta.get("customer_order_id") or reference,
            "merchantTransactionId": reference,
            "transactionTypeId": 1,
            "totalAmount": str(amount),
            "successUrl": return_url,
            "failUrl": return_url,
            "cancelUrl": return_url,
            "customerName": meta.get("customer_name") or "Amar School",
            "customerEmail": meta.get("customer_email") or "noreply@oceanedgetech.com",
            "customerAddress": meta.get("customer_address") or "Dhaka",
            "customerCity": meta.get("customer_city") or "Dhaka",
            "customerState": meta.get("customer_state") or "Dhaka",
            "customerPostcode": meta.get("customer_postcode") or "1000",
            "customerCountry": meta.get("customer_country") or "BD",
            "customerPhone": meta.get("customer_phone") or "01700000000",
            "productName": meta.get("product_name") or "Amar School subscription",
            "productProfile": "subscription",
            "productCategory": "Education",
        }
        try:
            response = requests.post(
                f"{self._base()}{self.init_path}",
                json=body,
                headers={
                    "Authorization": f"Bearer {token}",
                    "x-hash": self._hash(reference),
                    "Accept": "application/json",
                },
                timeout=self.timeout,
            )
            response.raise_for_status()
            data = response.json()
        except requests.RequestException as exc:
            raise PaymentGatewayError("EPS initialization failed.") from exc
        except ValueError as exc:
            raise PaymentGatewayError("EPS initialization response was invalid.") from exc

        redirect_url = (data or {}).get("RedirectURL") or (data or {}).get("RedirectUrl")
        if not redirect_url:
            raise PaymentGatewayError("EPS did not return a checkout URL.")
        return CheckoutSession(reference=reference, checkout_url=redirect_url, provider=self.name)

    def verify_transaction(self, reference: str) -> CallbackEvent:
        import requests

        token = self._token()
        try:
            response = requests.get(
                f"{self._base()}{self.verify_path}",
                params={"merchantTransactionId": reference},
                headers={
                    "Authorization": f"Bearer {token}",
                    "x-hash": self._hash(reference),
                    "Accept": "application/json",
                },
                timeout=self.timeout,
            )
            response.raise_for_status()
            data = response.json()
        except requests.RequestException as exc:
            raise PaymentGatewayError("EPS verification failed.") from exc
        except ValueError as exc:
            raise PaymentGatewayError("EPS verification response was invalid.") from exc

        status_raw = str((data or {}).get("Status") or "").strip().lower()
        status = {
            "success": PaymentStatus.PAID,
            "failed": PaymentStatus.FAILED,
            "cancel": PaymentStatus.CANCELLED,
            "cancelled": PaymentStatus.CANCELLED,
            "pending": PaymentStatus.PENDING,
        }.get(status_raw, PaymentStatus.PENDING)

        try:
            amount = Decimal(str((data or {}).get("TotalAmount") or "0"))
        except InvalidOperation as exc:
            raise PaymentGatewayError("EPS returned an invalid amount.") from exc

        return CallbackEvent(
            reference=str((data or {}).get("MerchantTransactionId") or reference),
            status=status,
            amount=amount,
            currency="BDT",
            raw=data if isinstance(data, dict) else {},
        )


def get_payment_gateway() -> BasePaymentGateway:
    """Return the configured gateway (mock for tests, eps for production)."""
    backend = (getattr(settings, "PAYMENT_GATEWAY", "") or "mock").lower()
    if backend == "mock":
        return MockPaymentGateway()
    if backend == "eps":
        return EPSPaymentGateway()
    raise PaymentGatewayError(f"Unsupported payment gateway: {backend}")
