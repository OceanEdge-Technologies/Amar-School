"""API integration tests for OTP verification, self-registration, and membership approval endpoints."""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.common.notifications.mock import MockSMSProvider
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    OTPPurpose,
    User,
    UserRole,
    UserStatus,
)
from apps.users.services import create_otp_challenge, verify_otp_challenge


class OTPAndRegistrationAPITests(APITestCase):
    """Integration tests for auth and approval REST endpoints."""

    def setUp(self):
        MockSMSProvider.clear()
        self.phone = "01712345678"
        self.normalized_phone = "+8801712345678"

        self.school = Institution.objects.create(
            name="Model School",
            code="model-school-api",
            institution_type=InstitutionType.SCHOOL,
        )

        self.head_teacher = User.objects.create_user(
            phone_number="01711112222",
            pin="1357",
            name="Principal Sir",
        )
        InstitutionMembership.all_objects.create(
            institution=self.school,
            user=self.head_teacher,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )

    def tearDown(self):
        MockSMSProvider.clear()

    def test_api_otp_request_and_verify_flow(self):
        """Request OTP via API and verify it successfully."""
        # 1. Request OTP
        url = reverse("api_v1:users:otp-request")
        resp = self.client.post(
            url,
            {"phone_number": self.phone, "purpose": "REGISTRATION"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.data["success"])
        self.assertIn("challenge_id", resp.data["data"])
        challenge_id = resp.data["data"]["challenge_id"]

        # Ensure raw OTP code is NOT in API response
        self.assertNotIn("otp_code", resp.data["data"])
        self.assertNotIn("code", resp.data["data"])

        # Retrieve raw code from mock SMS outbox for testing
        outbox = MockSMSProvider.get_outbox()
        self.assertEqual(len(outbox), 1)
        raw_code = outbox[0]["message_text"].rsplit(" ", 1)[-1][:6]

        # 2. Verify OTP
        verify_url = reverse("api_v1:users:otp-verify")
        verify_resp = self.client.post(
            verify_url,
            {
                "phone_number": self.phone,
                "purpose": "REGISTRATION",
                "otp_code": raw_code,
                "challenge_id": challenge_id,
            },
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_resp.data["data"]["verified"])
        self.assertIn("verification_token", verify_resp.data["data"])
        token = verify_resp.data["data"]["verification_token"]

        # 3. Register user with verification token
        register_url = reverse("api_v1:users:auth-register")
        reg_resp = self.client.post(
            register_url,
            {
                "phone_number": self.phone,
                "pin": "7531",
                "name": "API Applicant",
                "verification_token": token,
                "institution_id": self.school.id,
                "role": "STUDENT",
            },
            format="json",
        )
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reg_resp.data["user"]["phone_number"], self.normalized_phone)
        self.assertEqual(reg_resp.data["user"]["status"], UserStatus.ACTIVE)
        self.assertEqual(reg_resp.data["membership"]["status"], MembershipStatus.PENDING)

    def test_api_otp_verify_with_invalid_code(self):
        """Submitting invalid OTP code returns 400 Bad Request."""
        url = reverse("api_v1:users:otp-request")
        self.client.post(
            url,
            {"phone_number": self.phone, "purpose": "REGISTRATION"},
            format="json",
        )

        verify_url = reverse("api_v1:users:otp-verify")
        verify_resp = self.client.post(
            verify_url,
            {
                "phone_number": self.phone,
                "purpose": "REGISTRATION",
                "otp_code": "000000",
            },
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", verify_resp.data)

    def test_api_approval_endpoints(self):
        """Approve and reject membership API endpoints."""
        phone = "01733445566"
        _, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        register_url = reverse("api_v1:users:auth-register")
        reg_resp = self.client.post(
            register_url,
            {
                "phone_number": phone,
                "pin": "1357",
                "name": "Applicant To Approve",
                "verification_token": token,
                "institution_id": self.school.id,
                "role": "STUDENT",
            },
            format="json",
        )
        membership_id = reg_resp.data["membership"]["id"]

        # Authenticate as Head Teacher
        self.client.force_authenticate(user=self.head_teacher)

        approve_url = reverse(
            "api_v1:users:membership-approve",
            kwargs={"institution_id": self.school.id, "id": membership_id},
        )
        approve_resp = self.client.post(approve_url, format="json")
        self.assertEqual(approve_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_resp.data["status"], MembershipStatus.ACTIVE)

        # Unauthenticated approval attempt on another pending member
        phone_other = "01744556677"
        _, c2 = create_otp_challenge(phone_other, purpose=OTPPurpose.REGISTRATION)
        _, t2 = verify_otp_challenge(phone_other, purpose=OTPPurpose.REGISTRATION, otp_code=c2)
        reg_other = self.client.post(
            register_url,
            {
                "phone_number": phone_other,
                "pin": "1357",
                "verification_token": t2,
                "institution_id": self.school.id,
            },
            format="json",
        )
        m2_id = reg_other.data["membership"]["id"]

        self.client.force_authenticate(user=None)
        unauth_resp = self.client.post(
            reverse(
                "api_v1:users:membership-approve",
                kwargs={"institution_id": self.school.id, "id": m2_id},
            ),
            format="json",
        )
        self.assertEqual(unauth_resp.status_code, status.HTTP_401_UNAUTHORIZED)

        # 4. Attempting to approve an already ACTIVE membership returns 400
        self.client.force_authenticate(user=self.head_teacher)
        re_approve_resp = self.client.post(approve_url, format="json")
        self.assertEqual(re_approve_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # 5. Reject m2 membership with reason
        reject_url = reverse(
            "api_v1:users:membership-reject",
            kwargs={"institution_id": self.school.id, "id": m2_id},
        )
        reject_resp = self.client.post(
            reject_url, {"reason": "Incomplete documents"}, format="json"
        )
        self.assertEqual(reject_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(reject_resp.data["status"], MembershipStatus.INACTIVE)

        # 6. Rejecting an already inactive membership returns 400
        re_reject_resp = self.client.post(reject_url, {"reason": "Already rejected"}, format="json")
        self.assertEqual(re_reject_resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_api_otp_request_with_valid_and_invalid_institution(self):
        """OTP request with institution ID links to institution or 404s if missing."""
        url = reverse("api_v1:users:otp-request")
        resp = self.client.post(
            url,
            {
                "phone_number": "01788990011",
                "purpose": "REGISTRATION",
                "institution_id": self.school.id,
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        resp_bad = self.client.post(
            url,
            {
                "phone_number": "01788990022",
                "purpose": "REGISTRATION",
                "institution_id": 999999,
            },
            format="json",
        )
        self.assertEqual(resp_bad.status_code, status.HTTP_404_NOT_FOUND)

    def test_api_register_validation_error(self):
        """Registration with invalid token returns 400."""
        register_url = reverse("api_v1:users:auth-register")
        resp = self.client.post(
            register_url,
            {
                "phone_number": "01788990033",
                "pin": "1357",
                "verification_token": "nonexistent-token",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", resp.data)
