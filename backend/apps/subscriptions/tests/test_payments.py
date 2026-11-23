"""Provider-neutral payment flow tests (DEC-04)."""

import json
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType
from apps.subscriptions.constants import AssignmentStatus, PaymentStatus
from apps.subscriptions.models import InstitutionPlanAssignment, PaymentTransaction, Plan
from apps.subscriptions.payments import MockPaymentGateway
from apps.users.models import MembershipStatus, User, UserRole
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token

SECRET = "test-only-payment-secret"
CHECKOUT_BASE = "https://payments.example/checkout"


@pytest.mark.django_db
class TestPaymentFlow:
    @pytest.fixture(autouse=True)
    def payment_settings(self, settings):
        settings.PAYMENT_WEBHOOK_SECRET = SECRET
        settings.PAYMENT_CHECKOUT_BASE_URL = CHECKOUT_BASE

    @pytest.fixture(autouse=True)
    def setup(self):
        self.client = APIClient()
        self.institution = Institution.objects.create(
            name="Pay Test School",
            code="pay-school",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.ACTIVE,
        )
        self.other_institution = Institution.objects.create(
            name="Other Pay School",
            code="other-pay",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.ACTIVE,
        )
        self.head = User.objects.create_user(
            phone_number="01740000001", pin="5829", name="Pay Head"
        )
        add_institution_membership(
            user=self.head,
            institution=self.institution,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
            is_primary=True,
        )
        self.teacher = User.objects.create_user(
            phone_number="01740000002", pin="5829", name="Pay Teacher"
        )
        add_institution_membership(
            user=self.teacher,
            institution=self.institution,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )
        self.plan = Plan.objects.create(
            code="standard-pay-test",
            name="Standard",
            institution_type=InstitutionType.SCHOOL,
            price_amount=Decimal("1200.00"),
            currency_code="BDT",
            student_limit=500,
        )

    def auth(self, user, institution=None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {create_access_token(user)}"}
        if institution is not None:
            headers["HTTP_X_INSTITUTION_ID"] = str(institution.id)
        self.client.credentials(**headers)
        return self.client

    def checkout(self):
        self.auth(self.head, self.institution)
        return self.client.post(
            "/api/v1/subscriptions/checkout/", {"plan_id": str(self.plan.id)}, format="json"
        )

    def callback(self, reference, status=PaymentStatus.PAID, amount="1200.00", currency="BDT"):
        body = json.dumps(
            {
                "reference": reference,
                "status": status,
                "amount": amount,
                "currency": currency,
            }
        ).encode()
        signature = MockPaymentGateway().sign(body)
        self.client.credentials()
        return self.client.post(
            "/api/v1/subscriptions/payments/callback/",
            data=body,
            content_type="application/json",
            HTTP_X_PAYMENT_SIGNATURE=signature,
        )

    def test_checkout_requires_authentication(self):
        response = self.client.post(
            "/api/v1/subscriptions/checkout/", {"plan_id": str(self.plan.id)}, format="json"
        )
        assert response.status_code == 401

    def test_teacher_cannot_start_checkout(self):
        self.auth(self.teacher, self.institution)
        response = self.client.post(
            "/api/v1/subscriptions/checkout/", {"plan_id": str(self.plan.id)}, format="json"
        )
        assert response.status_code == 403

    def test_checkout_creates_pending_transaction(self):
        response = self.checkout()
        assert response.status_code == 201
        payload = response.json()
        assert payload["checkout_url"].startswith(CHECKOUT_BASE)
        assert payload["amount"] == "1200.00"
        transaction = PaymentTransaction.objects.get(provider_reference=payload["reference"])
        assert transaction.status == PaymentStatus.PENDING
        assert transaction.institution == self.institution

    def test_callback_with_bad_signature_is_rejected(self):
        reference = self.checkout().json()["reference"]
        body = json.dumps(
            {"reference": reference, "status": "PAID", "amount": "1200.00", "currency": "BDT"}
        ).encode()
        response = self.client.post(
            "/api/v1/subscriptions/payments/callback/",
            data=body,
            content_type="application/json",
            HTTP_X_PAYMENT_SIGNATURE="deadbeef",
        )
        assert response.status_code == 400
        assert PaymentTransaction.objects.get(provider_reference=reference).status == (
            PaymentStatus.PENDING
        )

    def test_amount_mismatch_does_not_activate(self):
        reference = self.checkout().json()["reference"]
        response = self.callback(reference, amount="1.00")
        assert response.status_code == 400
        assert PaymentTransaction.objects.get(provider_reference=reference).status == (
            PaymentStatus.PENDING
        )

    def test_verified_callback_activates_plan(self):
        reference = self.checkout().json()["reference"]
        response = self.callback(reference)
        assert response.status_code == 200
        transaction = PaymentTransaction.objects.get(provider_reference=reference)
        assert transaction.status == PaymentStatus.PAID
        assert transaction.paid_at is not None
        assignment = InstitutionPlanAssignment.objects.get(
            institution=self.institution, status=AssignmentStatus.ACTIVE
        )
        assert assignment.plan == self.plan

    def test_duplicate_callback_is_idempotent(self):
        reference = self.checkout().json()["reference"]
        assert self.callback(reference).status_code == 200
        second = self.callback(reference)
        assert second.status_code == 200
        assert second.json()["idempotent"] is True
        assert (
            InstitutionPlanAssignment.objects.filter(
                institution=self.institution, status=AssignmentStatus.ACTIVE
            ).count()
            == 1
        )

    def test_failed_callback_marks_transaction(self):
        reference = self.checkout().json()["reference"]
        response = self.callback(reference, status=PaymentStatus.FAILED)
        assert response.status_code == 200
        assert PaymentTransaction.objects.get(provider_reference=reference).status == (
            PaymentStatus.FAILED
        )
        assert not InstitutionPlanAssignment.objects.filter(
            institution=self.institution, status=AssignmentStatus.ACTIVE
        ).exists()

    def test_history_is_limited_to_institution_leadership(self):
        self.checkout()
        self.auth(self.teacher, self.institution)
        assert self.client.get("/api/v1/subscriptions/payments/").status_code == 403
        self.auth(self.head, self.institution)
        response = self.client.get("/api/v1/subscriptions/payments/")
        assert response.status_code == 200
        assert len(response.json()) == 1
