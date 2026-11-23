"""EPS (Easy Payment System) adapter tests — no network, no real money."""

import base64
import hashlib
import hmac
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType
from apps.subscriptions.constants import AssignmentStatus, PaymentStatus
from apps.subscriptions.models import InstitutionPlanAssignment, PaymentTransaction, Plan
from apps.subscriptions.payments import EPSPaymentGateway, PaymentGatewayError
from apps.users.models import MembershipStatus, User, UserRole
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token

HASH_KEY = "test-hash-key"
USERNAME = "eps-user"
PASSWORD = "eps-pass"


class FakeResponse:
    def __init__(self, payload, status_code=200):
        self._payload = payload
        self.status_code = status_code
        self.text = str(payload)

    def raise_for_status(self):
        if self.status_code >= 400:
            import requests

            raise requests.HTTPError(f"HTTP {self.status_code}")

    def json(self):
        return self._payload


@pytest.mark.django_db
class TestEPSPayments:
    @pytest.fixture(autouse=True)
    def eps_settings(self, settings):
        settings.PAYMENT_GATEWAY = "eps"
        settings.EPS_MERCHANT_ID = "merchant-1"
        settings.EPS_STORE_ID = "store-1"
        settings.EPS_HASH_KEY = HASH_KEY
        settings.EPS_USERNAME = USERNAME
        settings.EPS_PASSWORD = PASSWORD
        settings.APP_BASE_URL = "https://app.example"
        settings.PAYMENT_CHECKOUT_BASE_URL = "https://payments.example/checkout"

    @pytest.fixture(autouse=True)
    def data(self):
        self.institution = Institution.objects.create(
            name="EPS Test School",
            code="eps-school",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.ACTIVE,
            contact_phone="+8801700000000",
            contact_email="school@example.com",
        )
        self.head = User.objects.create_user(
            phone_number="01750000001", pin="5829", name="EPS Head"
        )
        add_institution_membership(
            user=self.head,
            institution=self.institution,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
            is_primary=True,
        )
        self.plan = Plan.objects.create(
            code="eps-standard",
            name="Standard",
            institution_type=InstitutionType.SCHOOL,
            price_amount=Decimal("5000.00"),
            currency_code="BDT",
            student_limit=500,
        )

    def auth(self):
        self.client = APIClient()
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {create_access_token(self.head)}",
            HTTP_X_INSTITUTION_ID=str(self.institution.id),
        )

    def test_hash_matches_documented_algorithm(self):
        expected = base64.b64encode(
            hmac.new(HASH_KEY.encode(), b"eps-user", hashlib.sha512).digest()
        ).decode()
        assert EPSPaymentGateway()._hash("eps-user") == expected

    def test_missing_credentials_blocks_checkout(self, settings):
        settings.EPS_HASH_KEY = ""
        self.auth()
        response = self.client.post(
            "/api/v1/subscriptions/checkout/", {"plan_id": str(self.plan.id)}, format="json"
        )
        assert response.status_code == 503
        assert (
            PaymentTransaction.objects.filter(institution=self.institution).first().status
            == PaymentStatus.FAILED
        )

    def test_checkout_initializes_eps_and_returns_redirect(self, monkeypatch):
        calls = []

        def fake_post(url, **kwargs):
            calls.append((url, kwargs))
            if url.endswith("/v1/Auth/GetToken"):
                return FakeResponse({"token": "eps-token"})
            return FakeResponse({"RedirectURL": "https://pg.eps.com.bd/PG?data=abc"})

        monkeypatch.setattr("requests.post", fake_post)
        self.auth()
        response = self.client.post(
            "/api/v1/subscriptions/checkout/", {"plan_id": str(self.plan.id)}, format="json"
        )
        assert response.status_code == 201
        payload = response.json()
        assert payload["checkout_url"] == "https://pg.eps.com.bd/PG?data=abc"
        assert payload["provider"] == "eps"

        init_url, init_kwargs = calls[1]
        assert init_url.endswith("/v1/EPSEngine/InitializeEPS")
        assert init_kwargs["headers"]["Authorization"] == "Bearer eps-token"
        assert init_kwargs["json"]["merchantTransactionId"] == payload["reference"]
        assert init_kwargs["json"]["totalAmount"] == "5000.00"
        expected_hash = base64.b64encode(
            hmac.new(HASH_KEY.encode(), payload["reference"].encode(), hashlib.sha512).digest()
        ).decode()
        assert init_kwargs["headers"]["x-hash"] == expected_hash

    def test_verified_success_activates_plan(self, monkeypatch):
        reference = "20261124000001"
        txn = PaymentTransaction.objects.create(
            institution=self.institution,
            plan=self.plan,
            provider="eps",
            provider_reference=reference,
            amount=Decimal("5000.00"),
            currency_code="BDT",
            created_by=self.head,
        )

        def fake_post(url, **kwargs):
            return FakeResponse({"token": "eps-token"})

        def fake_get(url, **kwargs):
            return FakeResponse(
                {
                    "MerchantTransactionId": reference,
                    "EpsTransactionId": "EPS-1",
                    "Status": "Success",
                    "TotalAmount": "5000.00",
                }
            )

        monkeypatch.setattr("requests.post", fake_post)
        monkeypatch.setattr("requests.get", fake_get)

        response = APIClient().get(
            "/api/v1/subscriptions/payments/eps/return/",
            {"merchantTransactionId": reference},
        )
        assert response.status_code == 302
        assert response.url.endswith("/settings?payment=success")
        txn.refresh_from_db()
        assert txn.status == PaymentStatus.PAID
        assert InstitutionPlanAssignment.objects.filter(
            institution=self.institution, status=AssignmentStatus.ACTIVE
        ).exists()

    def test_verified_failure_does_not_activate(self, monkeypatch):
        reference = "20261124000002"
        txn = PaymentTransaction.objects.create(
            institution=self.institution,
            plan=self.plan,
            provider="eps",
            provider_reference=reference,
            amount=Decimal("5000.00"),
            currency_code="BDT",
            created_by=self.head,
        )
        monkeypatch.setattr("requests.post", lambda *a, **k: FakeResponse({"token": "t"}))
        monkeypatch.setattr(
            "requests.get",
            lambda *a, **k: FakeResponse(
                {
                    "MerchantTransactionId": reference,
                    "Status": "Failed",
                    "TotalAmount": "5000.00",
                }
            ),
        )
        response = APIClient().get(
            "/api/v1/subscriptions/payments/eps/return/",
            {"merchantTransactionId": reference},
        )
        assert response.status_code == 302
        txn.refresh_from_db()
        assert txn.status == PaymentStatus.FAILED
        assert not InstitutionPlanAssignment.objects.filter(
            institution=self.institution, status=AssignmentStatus.ACTIVE
        ).exists()

    def test_amount_mismatch_is_rejected(self, monkeypatch):
        reference = "20261124000003"
        txn = PaymentTransaction.objects.create(
            institution=self.institution,
            plan=self.plan,
            provider="eps",
            provider_reference=reference,
            amount=Decimal("5000.00"),
            currency_code="BDT",
            created_by=self.head,
        )
        monkeypatch.setattr("requests.post", lambda *a, **k: FakeResponse({"token": "t"}))
        monkeypatch.setattr(
            "requests.get",
            lambda *a, **k: FakeResponse(
                {"MerchantTransactionId": reference, "Status": "Success", "TotalAmount": "1.00"}
            ),
        )
        response = APIClient().get(
            "/api/v1/subscriptions/payments/eps/return/",
            {"merchantTransactionId": reference},
        )
        assert response.status_code == 302
        assert response.url.endswith("payment=failed")
        txn.refresh_from_db()
        assert txn.status == PaymentStatus.PENDING

    def test_return_is_disabled_when_eps_not_active(self, settings):
        settings.PAYMENT_GATEWAY = "mock"
        response = APIClient().get(
            "/api/v1/subscriptions/payments/eps/return/",
            {"merchantTransactionId": "x"},
        )
        assert response.status_code == 404

    def test_unverified_gateway_errors_are_handled(self, monkeypatch):
        def boom(*args, **kwargs):
            raise PaymentGatewayError("down")

        monkeypatch.setattr(EPSPaymentGateway, "verify_transaction", boom)
        response = APIClient().get(
            "/api/v1/subscriptions/payments/eps/return/",
            {"merchantTransactionId": "unknown"},
        )
        assert response.status_code == 302
        assert response.url.endswith("payment=pending")
