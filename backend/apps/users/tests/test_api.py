"""Tests for User and InstitutionMembership REST API endpoints."""

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.institutions.models import Institution
from apps.users.models import (
    MembershipStatus,
    OTPPurpose,
    User,
    UserRole,
)
from apps.users.services import (
    add_institution_membership,
    create_otp_challenge,
    verify_otp_challenge,
)
from apps.users.tokens import create_access_token


@pytest.mark.django_db
class TestUserAndMembershipAPI:
    @pytest.fixture(autouse=True)
    def setup(self):
        self.client = APIClient()
        self.inst = Institution.objects.create(name="Central College", code="central-col")
        self.user = User.objects.create_user(
            phone_number="01711223344", pin="5829", name="Ayesha Siddiqua"
        )
        self.admin = User.objects.create_user(
            phone_number="01711223399", pin="5829", name="Head Teacher"
        )
        self.staff = User.objects.create_superuser(
            phone_number="01711223000", pin="5829", name="Platform Staff"
        )
        add_institution_membership(
            user=self.admin,
            institution=self.inst,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
            is_primary=True,
        )

    def _authenticate(self, user):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {create_access_token(user)}")

    def test_list_users(self):
        self._authenticate(self.staff)
        response = self.client.get("/api/v1/users/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert len(data) >= 1
        assert any(item["phone_number"] == "+8801711223344" for item in data)

    def test_filter_users_by_phone(self):
        self._authenticate(self.staff)
        response = self.client.get("/api/v1/users/?phone=01711223344")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert len(data) == 1
        assert data[0]["name"] == "Ayesha Siddiqua"

    def test_register_user_api(self):
        self._authenticate(self.staff)
        payload = {
            "phone_number": "01811334455",
            "pin": "6821",
            "name": "Kamal Hossain",
        }
        response = self.client.post("/api/v1/users/", payload, format="json")
        assert response.status_code == status.HTTP_201_CREATED
        data = response.json()
        assert data["phone_number"] == "+8801811334455"
        assert data["name"] == "Kamal Hossain"
        # Plaintext PIN is omitted from response
        assert "pin" not in data

    def test_register_duplicate_phone_fails(self):
        self._authenticate(self.staff)
        payload = {
            "phone_number": "01711223344",
            "pin": "6821",
            "name": "Duplicate User",
        }
        response = self.client.post("/api/v1/users/", payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_user_detail_api(self):
        self._authenticate(self.user)
        response = self.client.get(f"/api/v1/users/{self.user.id}/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["phone_number"] == "+8801711223344"

    def test_update_user_api(self):
        self._authenticate(self.user)
        payload = {"name": "Ayesha S. Updated"}
        response = self.client.patch(f"/api/v1/users/{self.user.id}/", payload, format="json")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["name"] == "Ayesha S. Updated"
        assert data["status"] == "ACTIVE"

    def test_change_pin_api(self):
        self._authenticate(self.user)
        payload = {"old_pin": "5829", "new_pin": "9182"}
        response = self.client.post(
            f"/api/v1/users/{self.user.id}/change-pin/", payload, format="json"
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["message"] == "PIN changed successfully."

    def test_change_pin_api_invalid_old_pin(self):
        self._authenticate(self.user)
        payload = {"old_pin": "0000", "new_pin": "9182"}
        response = self.client.post(
            f"/api/v1/users/{self.user.id}/change-pin/", payload, format="json"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_change_pin_requires_authentication(self):
        payload = {"old_pin": "5829", "new_pin": "9182"}
        response = self.client.post(
            f"/api/v1/users/{self.user.id}/change-pin/", payload, format="json"
        )
        assert response.status_code == status.HTTP_401_UNAUTHORIZED
        self.user.refresh_from_db()
        assert self.user.check_pin("5829")

    def test_change_pin_rejects_other_accounts(self):
        self._authenticate(self.user)
        payload = {"old_pin": "5829", "new_pin": "9182"}
        response = self.client.post(
            f"/api/v1/users/{self.admin.id}/change-pin/", payload, format="json"
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND
        self.admin.refresh_from_db()
        assert self.admin.check_pin("5829")

    def test_reset_pin_api(self):
        challenge, code = create_otp_challenge("01711223344", purpose=OTPPurpose.PIN_RESET)
        _, token = verify_otp_challenge(
            "01711223344",
            purpose=OTPPurpose.PIN_RESET,
            otp_code=code,
            challenge_id=str(challenge.id),
        )
        payload = {
            "phone_number": "01711223344",
            "new_pin": "9182",
            "verification_token": token,
        }
        response = self.client.post("/api/v1/users/reset-pin/", payload, format="json")
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["message"] == "PIN reset successfully."

    def test_membership_list_and_create_api(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {create_access_token(self.admin)}")

        # Create membership
        create_payload = {
            "user_id": self.user.id,
            "role": "TEACHER",
            "status": "ACTIVE",
            "is_primary": True,
        }
        res_create = self.client.post(
            f"/api/v1/institutions/{self.inst.id}/memberships/",
            create_payload,
            format="json",
        )
        assert res_create.status_code == status.HTTP_201_CREATED
        created_data = res_create.json()
        assert created_data["role"] == "TEACHER"
        assert created_data["institution"] == self.inst.id
        membership_id = created_data["id"]

        # List memberships for institution
        res_list = self.client.get(f"/api/v1/institutions/{self.inst.id}/memberships/")
        assert res_list.status_code == status.HTTP_200_OK
        list_data = res_list.json()
        assert any(item["user_phone"] == "+8801711223344" for item in list_data)

        # Retrieve membership detail
        res_detail = self.client.get(
            f"/api/v1/institutions/{self.inst.id}/memberships/{membership_id}/"
        )
        assert res_detail.status_code == status.HTTP_200_OK
        assert res_detail.json()["role"] == "TEACHER"

        # Patch membership status
        res_patch = self.client.patch(
            f"/api/v1/institutions/{self.inst.id}/memberships/{membership_id}/",
            {"status": "SUSPENDED"},
            format="json",
        )
        assert res_patch.status_code == status.HTTP_200_OK
        assert res_patch.json()["status"] == "SUSPENDED"
