"""Tests for the owner Platform Admin & subscription renewal/income APIs."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework import status

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType
from apps.subscriptions.constants import AssignmentStatus, PaymentStatus, PlanCode
from apps.subscriptions.models import InstitutionPlanAssignment, PaymentTransaction, Plan
from apps.subscriptions.services import SubscriptionService
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole
from apps.users.tokens import create_access_token


def _auth_client(api_client, user: User):
    token = create_access_token(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return api_client


@pytest.mark.django_db
class TestPlatformAdminDashboardAPI:
    def test_non_staff_cannot_access_platform_endpoints(self, api_client, institution_school):
        regular = User.objects.create_user(phone_number="+8801712340001", pin="246810", name="Head")
        _auth_client(api_client, regular)

        assert api_client.get("/api/v1/platform/overview/").status_code == status.HTTP_403_FORBIDDEN
        assert (
            api_client.post(
                f"/api/v1/platform/institutions/{institution_school.id}/renew/", {}
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )
        assert api_client.get("/api/v1/platform/payments/").status_code == status.HTTP_403_FORBIDDEN
        assert api_client.get("/api/v1/platform/users/").status_code == status.HTTP_403_FORBIDDEN
        assert (
            api_client.get("/api/v1/platform/audit-logs/").status_code == status.HTTP_403_FORBIDDEN
        )

    def test_overview_income_expiry_and_renewal_flow(self, api_client, owner, plans):
        plan = Plan.objects.filter(
            code=PlanCode.BASIC, institution_type=InstitutionType.SCHOOL
        ).first()
        assert plan is not None

        inst = Institution.objects.create(
            name="Mirpur Pilot High School",
            code="mirpur-pilot-99",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.SUSPENDED,
        )
        past_expiry = timezone.now() - timedelta(days=3)
        SubscriptionService.assign_plan(
            institution=inst,
            plan=plan,
            actor_user=owner,
            effective_to=past_expiry,
            note="Initial expired period",
        )
        PaymentTransaction.objects.create(
            institution=inst,
            plan=plan,
            provider="bkash",
            provider_reference="INIT-PAY-001",
            amount=Decimal("1000.00"),
            currency_code="BDT",
            status=PaymentStatus.PAID,
            paid_at=timezone.now() - timedelta(days=10),
        )

        _auth_client(api_client, owner)

        ov_res = api_client.get("/api/v1/platform/overview/")
        assert ov_res.status_code == status.HTTP_200_OK
        assert Decimal(ov_res.data["income"]["total_revenue"]) >= Decimal("1000.00")
        assert ov_res.data["institutions"]["expired_subscriptions"] >= 1
        assert any(row["id"] == inst.id for row in ov_res.data["attention_institutions"])

        # Renew for 30 days, reactivate institution, and record payment
        renew_res = api_client.post(
            f"/api/v1/platform/institutions/{inst.id}/renew/",
            {
                "duration_days": 30,
                "record_payment": True,
                "payment_amount": "1500.00",
                "payment_method": "bKash",
                "reactivate_institution": True,
                "note": "Monthly cash/bKash renewal",
            },
            format="json",
        )
        assert renew_res.status_code == status.HTTP_200_OK
        assert renew_res.data["institution_status"] == InstitutionStatus.ACTIVE
        assert Decimal(renew_res.data["payment"]["amount"]) == Decimal("1500.00")

        inst.refresh_from_db()
        assert inst.status == InstitutionStatus.ACTIVE
        active_assign = InstitutionPlanAssignment.objects.get(
            institution=inst, status=AssignmentStatus.ACTIVE
        )
        assert active_assign.effective_to > timezone.now() + timedelta(days=25)

        # Control endpoint can suspend and clear expiry (lifetime)
        ctrl_res = api_client.patch(
            f"/api/v1/platform/institutions/{inst.id}/control/",
            {"status": InstitutionStatus.SUSPENDED, "clear_expiry": True, "note": "Manual hold"},
            format="json",
        )
        assert ctrl_res.status_code == status.HTTP_200_OK
        assert ctrl_res.data["status"] == InstitutionStatus.SUSPENDED
        assert ctrl_res.data["expiry_state"] == "LIFETIME"

    def test_payments_and_users_management_with_safe_delete(
        self, api_client, owner, institution_school, plans
    ):
        plan = Plan.objects.filter(
            code=PlanCode.STANDARD, institution_type=InstitutionType.SCHOOL
        ).first()
        assert plan is not None

        _auth_client(api_client, owner)

        # Record a pending manual payment then mark it paid (+30 days)
        create_pay = api_client.post(
            "/api/v1/platform/payments/",
            {
                "institution_id": institution_school.id,
                "plan_id": str(plan.id),
                "amount": "2500.00",
                "provider": "nagad",
                "mark_paid": False,
                "note": "Awaiting verification",
            },
            format="json",
        )
        assert create_pay.status_code == status.HTTP_201_CREATED
        pay_id = create_pay.data["id"]

        mark_res = api_client.post(
            f"/api/v1/platform/payments/{pay_id}/mark-paid/",
            {"extend_days": 30},
            format="json",
        )
        assert mark_res.status_code == status.HTTP_200_OK
        assert mark_res.data["status"] == PaymentStatus.PAID

        pay_list = api_client.get(
            f"/api/v1/platform/payments/?institution_id={institution_school.id}"
        )
        assert pay_list.status_code == status.HTTP_200_OK
        assert pay_list.data["count"] >= 1

        # Create a regular user with membership, suspend, reset PIN, and force-delete
        member_user = User.objects.create_user(
            phone_number="+8801755500099", pin="246810", name="Test Teacher"
        )
        InstitutionMembership.all_objects.create(
            user=member_user,
            institution=institution_school,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
            is_primary=True,
        )

        users_res = api_client.get("/api/v1/platform/users/?search=01755500099")
        assert users_res.status_code == status.HTTP_200_OK
        assert users_res.data["count"] == 1

        patch_res = api_client.patch(
            f"/api/v1/platform/users/{member_user.id}/",
            {"is_active": False, "new_pin": "482913"},
            format="json",
        )
        assert patch_res.status_code == status.HTTP_200_OK
        assert patch_res.data["is_active"] is False

        del_self = api_client.delete(f"/api/v1/platform/users/{owner.id}/")
        assert del_self.status_code == status.HTTP_400_BAD_REQUEST

        del_other = api_client.delete(f"/api/v1/platform/users/{member_user.id}/")
        assert del_other.status_code == status.HTTP_200_OK
        assert not User.objects.filter(id=member_user.id).exists()

        audit_res = api_client.get("/api/v1/platform/audit-logs/")
        assert audit_res.status_code == status.HTTP_200_OK
        assert audit_res.data["count"] >= 1
