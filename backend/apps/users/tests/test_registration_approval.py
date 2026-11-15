"""Tests for registration with OTP verification and institution approval gates (AUTH-002, DEC-07)."""

from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase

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
from apps.users.services import (
    approve_institution_membership,
    create_otp_challenge,
    register_user_with_otp,
    reject_institution_membership,
    reset_pin_with_otp,
    verify_otp_challenge,
)


class RegistrationApprovalGateTests(TestCase):
    """Test user registration with OTP and administrative approval workflows."""

    def setUp(self):
        MockSMSProvider.clear()
        self.school = Institution.objects.create(
            name="Agrani High School",
            code="agrani-school-approval",
            institution_type=InstitutionType.SCHOOL,
        )
        self.coaching = Institution.objects.create(
            name="Apex Coaching Centre",
            code="apex-coaching-approval",
            institution_type=InstitutionType.COACHING_CENTER,
        )
        self.other_school = Institution.objects.create(
            name="Dhaka Collegiate School",
            code="dhaka-collegiate-approval",
            institution_type=InstitutionType.SCHOOL,
        )

        # Head Teacher for School
        self.head_teacher = User.objects.create_user(
            phone_number="01711111111",
            pin="1357",
            name="Mr. Headmaster",
        )
        InstitutionMembership.all_objects.create(
            institution=self.school,
            user=self.head_teacher,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )

        # Coaching Director for Coaching Center
        self.coaching_director = User.objects.create_user(
            phone_number="01822222222",
            pin="2468",
            name="Director Sahab",
        )
        InstitutionMembership.all_objects.create(
            institution=self.coaching,
            user=self.coaching_director,
            role=UserRole.COACHING_DIRECTOR,
            status=MembershipStatus.ACTIVE,
        )

        # Authorized Staff for School
        self.staff_user = User.objects.create_user(
            phone_number="01933333333",
            pin="3579",
            name="Office Staff",
        )
        InstitutionMembership.all_objects.create(
            institution=self.school,
            user=self.staff_user,
            role=UserRole.AUTHORIZED_STAFF,
            status=MembershipStatus.ACTIVE,
        )

        # Regular Teacher
        self.teacher_user = User.objects.create_user(
            phone_number="01644444444",
            pin="4680",
            name="Assistant Teacher",
        )
        InstitutionMembership.all_objects.create(
            institution=self.school,
            user=self.teacher_user,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )

        # Student user
        self.student_user = User.objects.create_user(
            phone_number="01555555555",
            pin="5791",
            name="Student One",
        )
        InstitutionMembership.all_objects.create(
            institution=self.school,
            user=self.student_user,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        )

    def tearDown(self):
        MockSMSProvider.clear()

    def test_register_user_with_otp_and_institution_creates_pending_account(self):
        """Self-registration with institution creates User and Membership in PENDING status (DEC-07)."""
        phone = "01799887766"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="New Applicant",
            verification_token=token,
            institution_id=self.school.id,
            role=UserRole.STUDENT,
        )

        self.assertIsNotNone(user)
        self.assertEqual(user.status, UserStatus.PENDING)
        self.assertFalse(user.is_active)
        self.assertTrue(user.check_pin("1357"))

        self.assertIsNotNone(membership)
        self.assertEqual(membership.institution_id, self.school.id)
        self.assertEqual(membership.role, UserRole.STUDENT)
        self.assertEqual(membership.status, MembershipStatus.PENDING)

    def test_register_user_with_otp_direct_code(self):
        """Registration can verify and consume raw OTP code in a single atomic step."""
        phone = "01788776655"
        _, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="2468",
            name="Direct Registrant",
            otp_code=code,
            institution_id=self.coaching.id,
            role=UserRole.TEACHER,
        )

        self.assertEqual(user.status, UserStatus.PENDING)
        self.assertEqual(membership.status, MembershipStatus.PENDING)
        self.assertEqual(membership.institution_id, self.coaching.id)

    def test_head_teacher_approves_school_membership(self):
        """Head Teacher can approve a pending membership, activating membership and user."""
        phone = "01766554433"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="Student Candidate",
            verification_token=token,
            institution_id=self.school.id,
        )

        self.assertEqual(membership.status, MembershipStatus.PENDING)
        self.assertEqual(user.status, UserStatus.PENDING)

        approved = approve_institution_membership(membership.id, actor=self.head_teacher)
        self.assertEqual(approved.status, MembershipStatus.ACTIVE)

        user.refresh_from_db()
        self.assertEqual(user.status, UserStatus.ACTIVE)
        self.assertTrue(user.is_active)

    def test_coaching_director_approves_coaching_membership(self):
        """Coaching Director can approve pending memberships in coaching center tenant."""
        phone = "01811223344"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="2468",
            name="Coaching Student",
            verification_token=token,
            institution_id=self.coaching.id,
        )

        approved = approve_institution_membership(membership.id, actor=self.coaching_director)
        self.assertEqual(approved.status, MembershipStatus.ACTIVE)

        user.refresh_from_db()
        self.assertEqual(user.status, UserStatus.ACTIVE)

    def test_authorized_staff_can_approve_membership(self):
        """Authorized Staff in the institution can approve pending memberships."""
        phone = "01944556677"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="3579",
            name="Applicant",
            verification_token=token,
            institution_id=self.school.id,
        )

        approved = approve_institution_membership(membership.id, actor=self.staff_user)
        self.assertEqual(approved.status, MembershipStatus.ACTIVE)

    def test_regular_teacher_cannot_approve_membership(self):
        """Regular teachers are not permitted to approve memberships (raises PermissionDenied)."""
        phone = "01533221100"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        _, membership = register_user_with_otp(
            phone_number=phone,
            pin="4680",
            name="Applicant",
            verification_token=token,
            institution_id=self.school.id,
        )

        with self.assertRaises(PermissionDenied):
            approve_institution_membership(membership.id, actor=self.teacher_user)

    def test_student_cannot_approve_membership(self):
        """Students are not permitted to approve memberships."""
        phone = "01599887766"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        _, membership = register_user_with_otp(
            phone_number=phone,
            pin="5791",
            name="Applicant",
            verification_token=token,
            institution_id=self.school.id,
        )

        with self.assertRaises(PermissionDenied):
            approve_institution_membership(membership.id, actor=self.student_user)

    def test_cross_institution_isolation_prevents_approval(self):
        """Head Teacher of School A cannot approve memberships of School B (Tenant Isolation)."""
        # Create a head teacher in other_school
        other_head_teacher = User.objects.create_user(
            phone_number="01799990000",
            pin="7531",
            name="Other School Headmaster",
        )
        InstitutionMembership.all_objects.create(
            institution=self.other_school,
            user=other_head_teacher,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )

        phone = "01788881111"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        # Registered in self.school
        _, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="Agrani Student",
            verification_token=token,
            institution_id=self.school.id,
        )

        # other_head_teacher tries to approve membership in self.school
        with self.assertRaises(PermissionDenied):
            approve_institution_membership(membership.id, actor=other_head_teacher)

    def test_approving_already_active_membership_fails(self):
        """Attempting to approve a membership that is not PENDING raises ValidationError."""
        phone = "01777772222"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        _, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            verification_token=token,
            institution_id=self.school.id,
        )
        approve_institution_membership(membership.id, actor=self.head_teacher)

        # Second approval attempt should fail
        with self.assertRaises(ValidationError) as ctx:
            approve_institution_membership(membership.id, actor=self.head_teacher)
        self.assertIn("not pending approval", str(ctx.exception))

    def test_rejection_of_pending_membership(self):
        """Authorized administrator can reject a pending membership with a reason."""
        phone = "01766663333"
        challenge, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="Rejected Applicant",
            verification_token=token,
            institution_id=self.school.id,
        )

        rejected = reject_institution_membership(
            membership.id, actor=self.head_teacher, reason="Invalid student records"
        )
        self.assertEqual(rejected.status, MembershipStatus.INACTIVE)

    def test_reset_pin_with_otp_verification(self):
        """PIN reset requires valid OTP verification and updates cryptographic hash."""
        user = User.objects.create_user(phone_number="01755554444", pin="2468", name="Forgot PIN")

        challenge, code = create_otp_challenge(user.phone_number, purpose=OTPPurpose.PIN_RESET)
        _, token = verify_otp_challenge(
            user.phone_number, purpose=OTPPurpose.PIN_RESET, otp_code=code
        )

        updated_user = reset_pin_with_otp(
            phone_number=user.phone_number,
            new_pin="9998",
            verification_token=token,
        )

        self.assertTrue(updated_user.check_pin("9998"))
        self.assertFalse(updated_user.check_pin("1111"))
