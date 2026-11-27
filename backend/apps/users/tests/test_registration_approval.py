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
        self.assertEqual(user.status, UserStatus.ACTIVE)
        self.assertTrue(user.is_active)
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

        self.assertEqual(user.status, UserStatus.ACTIVE)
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
        self.assertEqual(user.status, UserStatus.ACTIVE)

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

    # ------------------------------------------------------------------
    # Self-service institution onboarding (no platform-admin bootstrap)
    # ------------------------------------------------------------------

    def _verified_token(self, phone: str) -> str:
        _, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)
        _, token = verify_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION, otp_code=code)
        return token

    def test_create_institution_registration_makes_creator_active_head(self):
        """A verified user can create a school and becomes its active Head Teacher."""
        phone = "01740000101"
        token = self._verified_token(phone)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="New Head Teacher",
            verification_token=token,
            mode="create",
            institution_name="Sunrise Model School",
            institution_type=InstitutionType.SCHOOL,
            role=UserRole.HEAD_TEACHER,
        )

        user.refresh_from_db()
        membership.refresh_from_db()
        institution = Institution.objects.get(code="sunrise-model-school")

        self.assertEqual(user.status, UserStatus.ACTIVE)
        self.assertTrue(user.is_active)
        self.assertEqual(membership.role, UserRole.HEAD_TEACHER)
        self.assertEqual(membership.status, MembershipStatus.ACTIVE)
        self.assertEqual(membership.institution_id, institution.id)
        self.assertEqual(institution.created_by_id, user.id)
        self.assertEqual(institution.contact_phone, "+8801740000101")

    def test_create_coaching_institution_assigns_director_role(self):
        """A new coaching center registration makes the creator its Director."""
        phone = "01740000102"
        token = self._verified_token(phone)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="New Director",
            verification_token=token,
            mode="create",
            institution_name="Apex Preparation Coaching",
            institution_type=InstitutionType.COACHING_CENTER,
        )

        self.assertEqual(membership.role, UserRole.COACHING_DIRECTOR)
        self.assertEqual(membership.status, MembershipStatus.ACTIVE)
        self.assertEqual(user.status, UserStatus.ACTIVE)

    def test_join_request_cannot_claim_leadership_role(self):
        """A join request must not create a pending Head Teacher membership."""
        phone = "01740000103"
        token = self._verified_token(phone)

        with self.assertRaises(ValidationError):
            register_user_with_otp(
                phone_number=phone,
                pin="1357",
                name="Want To Be Head",
                verification_token=token,
                mode="join",
                institution_id=self.school.id,
                role=UserRole.HEAD_TEACHER,
            )

    def test_approving_teacher_creates_teacher_profile(self):
        """Teacher approval provisions a TeacherProfile for the directory."""
        from apps.teachers.models import TeacherProfile

        phone = "01740000104"
        token = self._verified_token(phone)
        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="New Teacher",
            verification_token=token,
            mode="join",
            institution_id=self.school.id,
            role=UserRole.TEACHER,
        )

        approve_institution_membership(membership.id, actor=self.head_teacher)

        profile = TeacherProfile.all_objects.get(
            institution=self.school, membership_id=membership.id
        )
        self.assertEqual(profile.name_en, "New Teacher")
        self.assertEqual(profile.membership.user_id, user.id)

    def test_approving_student_with_setup_creates_profile_and_enrollment(self):
        """Student approval can atomically create the profile and class enrollment."""
        import datetime

        from apps.academic.models import AcademicClass, AcademicYear, AcademicYearStatus, ClassType
        from apps.institutions.context import tenant_context
        from apps.students.models import StudentProfile

        with tenant_context(self.school.id):
            year = AcademicYear.objects.create(
                institution=self.school,
                name="2026",
                code="AY-2026",
                start_date=datetime.date(2026, 1, 1),
                end_date=datetime.date(2026, 12, 31),
                status=AcademicYearStatus.ACTIVE,
                is_active=True,
            )
            class_grade = AcademicClass.objects.create(
                institution=self.school,
                academic_year=year,
                name="Class 9",
                code="CLS-9",
                class_type=ClassType.CLASS_GRADE,
                sort_order=9,
            )

        phone = "01740000105"
        token = self._verified_token(phone)
        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="New Student",
            verification_token=token,
            mode="join",
            institution_id=self.school.id,
            role=UserRole.STUDENT,
        )

        approve_institution_membership(
            membership.id,
            actor=self.head_teacher,
            student_data={
                "student_id": "ST-9001",
                "academic_year_id": str(year.id),
                "class_grade_id": str(class_grade.id),
                "guardian_name": "Guardian",
                "guardian_phone": "01740000106",
            },
        )

        profile = StudentProfile.all_objects.get(institution=self.school, user=user)
        self.assertEqual(profile.student_id, "ST-9001")
        self.assertTrue(profile.enrollments.filter(class_grade=class_grade).exists())

    def test_login_for_pending_membership_returns_limited_context(self):
        """Pending applicants can sign in and receive their pending membership."""
        phone = "01740000107"
        token = self._verified_token(phone)
        register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="Pending Teacher",
            verification_token=token,
            mode="join",
            institution_id=self.school.id,
            role=UserRole.TEACHER,
        )

        response = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": phone, "pin": "1357"},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["memberships"], [])
        self.assertEqual(len(payload["pending_memberships"]), 1)
        self.assertEqual(payload["pending_memberships"][0]["status"], MembershipStatus.PENDING)

    def test_api_create_institution_registration(self):
        """The public registration endpoint accepts create-mode onboarding."""
        phone = "01740000108"
        token = self._verified_token(phone)

        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": phone,
                "pin": "1357",
                "name": "API Head",
                "verification_token": token,
                "mode": "create",
                "institution_name": "API Public School",
                "institution_type": "SCHOOL",
                "role": "HEAD_TEACHER",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["membership"]["status"], MembershipStatus.ACTIVE)
        self.assertTrue(Institution.objects.filter(code="api-public-school").exists())

    def test_api_student_approval_with_enrollment_payload(self):
        """The approval endpoint accepts student setup and enrolls the student."""
        import datetime

        from apps.academic.models import AcademicClass, AcademicYear, AcademicYearStatus, ClassType
        from apps.institutions.context import tenant_context
        from apps.students.models import StudentProfile

        with tenant_context(self.school.id):
            year = AcademicYear.objects.create(
                institution=self.school,
                name="2027",
                code="AY-2027",
                start_date=datetime.date(2027, 1, 1),
                end_date=datetime.date(2027, 12, 31),
                status=AcademicYearStatus.ACTIVE,
                is_active=True,
            )
            class_grade = AcademicClass.objects.create(
                institution=self.school,
                academic_year=year,
                name="Class 10",
                code="CLS-10",
                class_type=ClassType.CLASS_GRADE,
                sort_order=10,
            )

        phone = "01740000109"
        token = self._verified_token(phone)
        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="API Student",
            verification_token=token,
            mode="join",
            institution_id=self.school.id,
            role=UserRole.STUDENT,
        )

        login_response = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": self.head_teacher.phone_number, "pin": "1357"},
            content_type="application/json",
        )
        access = login_response.json()["access_token"]

        response = self.client.post(
            f"/api/v1/institutions/{self.school.id}/memberships/{membership.id}/approve/",
            {
                "student": {
                    "student_id": "ST-API-10",
                    "academic_year_id": str(year.id),
                    "class_grade_id": str(class_grade.id),
                    "guardian_name": "API Guardian",
                    "guardian_phone": "01740000110",
                }
            },
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(
            StudentProfile.all_objects.filter(
                institution=self.school, user=user, student_id="ST-API-10"
            ).exists()
        )

    def test_end_to_end_self_serve_onboarding_and_limited_access(self):
        """Create a school, join as teacher, verify limited access, then approve."""
        from apps.teachers.models import TeacherProfile

        phone = "01740000111"
        token = self._verified_token(phone)
        head, _ = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="E2E Head",
            verification_token=token,
            mode="create",
            institution_name="E2E Model School",
            institution_type=InstitutionType.SCHOOL,
        )
        institution = Institution.objects.get(created_by=head)

        teacher_phone = "01740000112"
        teacher_token = self._verified_token(teacher_phone)
        teacher, membership = register_user_with_otp(
            phone_number=teacher_phone,
            pin="2468",
            name="E2E Teacher",
            verification_token=teacher_token,
            mode="join",
            institution_id=institution.id,
            role=UserRole.TEACHER,
        )

        pending_login = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": teacher_phone, "pin": "2468"},
            content_type="application/json",
        )
        self.assertEqual(pending_login.status_code, 200)
        pending_payload = pending_login.json()
        self.assertEqual(pending_payload["memberships"], [])
        self.assertEqual(len(pending_payload["pending_memberships"]), 1)

        pending_access = self.client.get(
            "/api/v1/students/",
            HTTP_AUTHORIZATION=f"Bearer {pending_payload['access_token']}",
            HTTP_X_INSTITUTION_ID=str(institution.id),
        )
        self.assertIn(pending_access.status_code, (401, 403, 404))

        head_login = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": phone, "pin": "1357"},
            content_type="application/json",
        )
        head_access = head_login.json()["access_token"]
        approval = self.client.post(
            f"/api/v1/institutions/{institution.id}/memberships/{membership.id}/approve/",
            {},
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {head_access}",
        )
        self.assertEqual(approval.status_code, 200)
        self.assertTrue(
            TeacherProfile.all_objects.filter(
                institution=institution, membership_id=membership.id
            ).exists()
        )

        active_login = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": teacher_phone, "pin": "2468"},
            content_type="application/json",
        )
        active_payload = active_login.json()
        self.assertEqual(active_payload["pending_memberships"], [])
        self.assertEqual(len(active_payload["memberships"]), 1)
        self.assertEqual(active_payload["memberships"][0]["status"], MembershipStatus.ACTIVE)
        self.assertEqual(active_payload["memberships"][0]["institution_type"], "SCHOOL")
        self.assertIsNotNone(teacher.id)
