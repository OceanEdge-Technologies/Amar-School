"""Regression tests for OTP-verified PIN reset (OCE-123)."""

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.users.models import OTPPurpose, User
from apps.users.services import create_otp_challenge, verify_otp_challenge


def _pin_reset_token(phone: str) -> tuple[str, str]:
    challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.PIN_RESET)
    _, token = verify_otp_challenge(
        phone, purpose=OTPPurpose.PIN_RESET, otp_code=code, challenge_id=str(challenge.id)
    )
    return token, challenge.id


@pytest.mark.django_db
class TestPinResetSecurity:
    def test_bare_phone_and_new_pin_is_rejected(self):
        user = User.objects.create_user(
            phone_number="+8801811300001", pin="1357", name="Reset User"
        )
        response = APIClient().post(
            "/api/v1/users/reset-pin/",
            {"phone_number": user.phone_number, "new_pin": "9182"},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        user.refresh_from_db()
        assert user.check_pin("1357")
        assert not user.check_pin("9182")

    def test_invalid_verification_token_is_rejected(self):
        user = User.objects.create_user(
            phone_number="+8801811300002", pin="1357", name="Reset User"
        )
        response = APIClient().post(
            "/api/v1/users/reset-pin/",
            {
                "phone_number": user.phone_number,
                "new_pin": "9182",
                "verification_token": "not-a-real-token",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        user.refresh_from_db()
        assert user.check_pin("1357")

    def test_valid_pin_reset_token_changes_pin_once(self):
        phone = "+8801811300003"
        user = User.objects.create_user(phone_number=phone, pin="1357", name="Reset User")
        token, _ = _pin_reset_token(phone)
        client = APIClient()

        first = client.post(
            "/api/v1/users/reset-pin/",
            {"phone_number": phone, "new_pin": "9182", "verification_token": token},
            format="json",
        )
        assert first.status_code == status.HTTP_200_OK
        user.refresh_from_db()
        assert user.check_pin("9182")

        second = client.post(
            "/api/v1/users/reset-pin/",
            {"phone_number": phone, "new_pin": "2468", "verification_token": token},
            format="json",
        )
        assert second.status_code == status.HTTP_400_BAD_REQUEST
        user.refresh_from_db()
        assert user.check_pin("9182")

    def test_valid_otp_code_reset_flow(self):
        phone = "+8801811300004"
        user = User.objects.create_user(phone_number=phone, pin="1357", name="Reset User")
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.PIN_RESET)

        response = APIClient().post(
            "/api/v1/users/reset-pin/",
            {
                "phone_number": phone,
                "new_pin": "9182",
                "otp_code": code,
                "challenge_id": str(challenge.id),
            },
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        user.refresh_from_db()
        assert user.check_pin("9182")

    def test_token_for_another_purpose_is_rejected(self):
        phone = "+8801811300005"
        user = User.objects.create_user(phone_number=phone, pin="1357", name="Reset User")
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.LOGIN)
        _, token = verify_otp_challenge(
            phone, purpose=OTPPurpose.LOGIN, otp_code=code, challenge_id=str(challenge.id)
        )

        response = APIClient().post(
            "/api/v1/users/reset-pin/",
            {"phone_number": phone, "new_pin": "9182", "verification_token": token},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        user.refresh_from_db()
        assert user.check_pin("1357")

    def test_unknown_phone_does_not_leak_account_existence(self):
        response = APIClient().post(
            "/api/v1/users/reset-pin/",
            {"phone_number": "+8801811300099", "new_pin": "9182"},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
