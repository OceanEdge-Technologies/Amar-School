"""Tests for registration with OTP verification and institution approval gates (AUTH-002, DEC-07)."""

import datetime

from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase

from apps.academic.models import AcademicClass, AcademicYear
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

    def _pending_member(self, phone, institution, role, name="Pending Member"):
        """Create an account with a PENDING membership (legacy approval flow)."""
        user = User.objects.create_user(phone_number=phone, pin="1357", name=name)
        membership = InstitutionMembership.all_objects.create(
            institution=institution,
            user=user,
            role=role,
            status=MembershipStatus.PENDING,
            is_primary=True,
        )
        return user, membership

    def test_register_user_with_otp_and_institution_joins_immediately(self):
        """Self-registration with an institution code activates the membership immediately."""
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
        self.assertEqual(membership.status, MembershipStatus.ACTIVE)

    def test_register_user_with_otp_direct_code(self):
        """Registration can verify and consume raw OTP code in a single atomic step."""
        phone = "01788776655"
        _, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="2468",
            name="Direct Registrant",
            otp_code=code,
            institution_id=self.school.id,
            role=UserRole.TEACHER,
        )

        self.assertEqual(user.status, UserStatus.ACTIVE)
        self.assertEqual(membership.status, MembershipStatus.ACTIVE)
        self.assertEqual(membership.institution_id, self.school.id)

    def test_join_with_institution_code_activates_membership(self):
        """Joining with the school join code activates membership without approval."""
        phone = "01788776656"
        _, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="2468",
            name="Code Joiner",
            otp_code=code,
            mode="join",
            institution_code=self.school.code.upper(),
            role=UserRole.TEACHER,
        )

        self.assertEqual(user.status, UserStatus.ACTIVE)
        self.assertIsNotNone(membership)
        self.assertEqual(membership.institution_id, self.school.id)
        self.assertEqual(membership.status, MembershipStatus.ACTIVE)

    def test_join_with_unknown_code_is_rejected(self):
        """An invalid join code fails without creating an account."""
        phone = "01788776657"
        _, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)

        with self.assertRaises(ValidationError):
            register_user_with_otp(
                phone_number=phone,
                pin="2468",
                name="Bad Code",
                otp_code=code,
                mode="join",
                institution_code="does-not-exist",
                role=UserRole.TEACHER,
            )

        self.assertFalse(User.objects.filter(phone_number="+8801788776657").exists())

    def test_leader_can_register_without_institution(self):
        """A head teacher can create an account without a school, for later onboarding."""
        phone = "01788776658"
        _, code = create_otp_challenge(phone, purpose=OTPPurpose.REGISTRATION)

        user, membership = register_user_with_otp(
            phone_number=phone,
            pin="2468",
            name="Solo Head",
            otp_code=code,
            mode="create",
            role=UserRole.HEAD_TEACHER,
        )

        self.assertEqual(user.status, UserStatus.ACTIVE)
        self.assertIsNone(membership)
        self.assertFalse(InstitutionMembership.all_objects.filter(user=user).exists())

    def test_head_teacher_approves_school_membership(self):
        """Head Teacher can approve a pending membership, activating membership and user."""
        user, membership = self._pending_member(
            "01766554433", self.school, UserRole.STUDENT, "Student Candidate"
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
        user, membership = self._pending_member(
            "01811223344", self.coaching, UserRole.STUDENT, "Coaching Student"
        )

        approved = approve_institution_membership(membership.id, actor=self.coaching_director)
        self.assertEqual(approved.status, MembershipStatus.ACTIVE)

        user.refresh_from_db()
        self.assertEqual(user.status, UserStatus.ACTIVE)

    def test_authorized_staff_can_approve_membership(self):
        """Authorized Staff in the institution can approve pending memberships."""
        _, membership = self._pending_member(
            "01944556677", self.school, UserRole.STUDENT, "Applicant"
        )

        approved = approve_institution_membership(membership.id, actor=self.staff_user)
        self.assertEqual(approved.status, MembershipStatus.ACTIVE)

    def test_regular_teacher_cannot_approve_membership(self):
        """Regular teachers are not permitted to approve memberships (raises PermissionDenied)."""
        _, membership = self._pending_member(
            "01533221100", self.school, UserRole.STUDENT, "Applicant"
        )

        with self.assertRaises(PermissionDenied):
            approve_institution_membership(membership.id, actor=self.teacher_user)

    def test_student_cannot_approve_membership(self):
        """Students are not permitted to approve memberships."""
        _, membership = self._pending_member(
            "01599887766", self.school, UserRole.STUDENT, "Applicant"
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

        # Pending membership in self.school
        _, membership = self._pending_member(
            "01788881111", self.school, UserRole.STUDENT, "Agrani Student"
        )

        # other_head_teacher tries to approve membership in self.school
        with self.assertRaises(PermissionDenied):
            approve_institution_membership(membership.id, actor=other_head_teacher)

    def test_approving_already_active_membership_fails(self):
        """Attempting to approve a membership that is not PENDING raises ValidationError."""
        _, membership = self._pending_member(
            "01777772222", self.school, UserRole.STUDENT, "Already Active"
        )
        approve_institution_membership(membership.id, actor=self.head_teacher)

        # Second approval attempt should fail
        with self.assertRaises(ValidationError) as ctx:
            approve_institution_membership(membership.id, actor=self.head_teacher)
        self.assertIn("not pending approval", str(ctx.exception))

    def test_rejection_of_pending_membership(self):
        """Authorized administrator can reject a pending membership with a reason."""
        _, membership = self._pending_member(
            "01766663333", self.school, UserRole.STUDENT, "Rejected Applicant"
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

        user, membership = self._pending_member(
            "01740000104", self.school, UserRole.TEACHER, "New Teacher"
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
        user, membership = self._pending_member(phone, self.school, UserRole.STUDENT, "New Student")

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
        self._pending_member(phone, self.school, UserRole.TEACHER, "Pending Teacher")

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
        user, membership = self._pending_member(phone, self.school, UserRole.STUDENT, "API Student")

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

    def test_end_to_end_leadership_onboarding_and_code_join(self):
        """Lead signs up solo, onboards a school, then a teacher joins by code."""
        from apps.teachers.models import TeacherProfile

        phone = "01740000111"
        token = self._verified_token(phone)
        head, membership = register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="E2E Head",
            verification_token=token,
            mode="create",
            role=UserRole.HEAD_TEACHER,
        )
        self.assertIsNone(membership)

        head_login = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": phone, "pin": "1357"},
            content_type="application/json",
        )
        head_access = head_login.json()["access_token"]

        onboard = self.client.post(
            "/api/v1/institutions/onboard/",
            {"name": "E2E Model School", "institution_type": "SCHOOL"},
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {head_access}",
        )
        self.assertEqual(onboard.status_code, 201)
        institution_id = onboard.json()["institution"]["id"]
        join_code = onboard.json()["institution"]["code"]
        self.assertTrue(join_code)

        teacher_phone = "01740000112"
        teacher_token = self._verified_token(teacher_phone)
        teacher, teacher_membership = register_user_with_otp(
            phone_number=teacher_phone,
            pin="2468",
            name="E2E Teacher",
            verification_token=teacher_token,
            mode="join",
            institution_code=join_code,
            role=UserRole.TEACHER,
        )
        self.assertEqual(teacher.status, UserStatus.ACTIVE)
        self.assertEqual(teacher_membership.status, MembershipStatus.ACTIVE)
        self.assertTrue(
            TeacherProfile.all_objects.filter(
                institution_id=institution_id, membership=teacher_membership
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
        self.assertEqual(active_payload["memberships"][0]["institution_code"], join_code)

        access = self.client.get(
            "/api/v1/academic-years/",
            HTTP_AUTHORIZATION=f"Bearer {active_payload['access_token']}",
            HTTP_X_INSTITUTION_ID=str(institution_id),
        )
        self.assertEqual(access.status_code, 200)

    def test_onboard_with_logo_and_info_then_join_student_teacher_staff(self):
        """Head teacher onboards school with logo & info; code adds student, teacher, and staff."""
        import tempfile

        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings

        from apps.students.models import StudentProfile
        from apps.teachers.models import TeacherProfile

        head_phone = "01740000121"
        head_token = self._verified_token(head_phone)
        register_user_with_otp(
            phone_number=head_phone,
            pin="1357",
            name="Bangla Head",
            verification_token=head_token,
            mode="create",
            role=UserRole.HEAD_TEACHER,
        )
        head_login = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": head_phone, "pin": "1357"},
            content_type="application/json",
        )
        head_access = head_login.json()["access_token"]

        logo_bytes = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
            b"\x00\x00\x03\x01\x01\x00\xc9\xfe\x92\xef\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        with tempfile.TemporaryDirectory() as media_dir:
            with override_settings(MEDIA_ROOT=media_dir):
                logo_file = SimpleUploadedFile(
                    "school_logo.png", logo_bytes, content_type="image/png"
                )
                onboard = self.client.post(
                    "/api/v1/institutions/onboard/",
                    {
                        "name": "সূর্যোদয় মডেল স্কুল",
                        "institution_type": "SCHOOL",
                        "eiin_or_reg_no": "108425",
                        "contact_phone": "01740000121",
                        "contact_email": "info@sunrise.edu.bd",
                        "address": "Mirpur-10, Dhaka",
                        "logo": logo_file,
                    },
                    HTTP_AUTHORIZATION=f"Bearer {head_access}",
                )

                self.assertEqual(onboard.status_code, 201)
                inst_data = onboard.json()["institution"]
                join_code = inst_data["code"]
                self.assertTrue(join_code.startswith("sch-"))
                self.assertEqual(inst_data["eiin_or_reg_no"], "108425")
                self.assertEqual(inst_data["address"], "Mirpur-10, Dhaka")
                self.assertEqual(inst_data["contact_email"], "info@sunrise.edu.bd")
                self.assertTrue(inst_data["logo_url"])

                # Anonymous join-code lookup returns safe summary with logo_url
                lookup = self.client.get(f"/api/v1/institutions/join-code/?code={join_code}")
                self.assertEqual(lookup.status_code, 200)
                lookup_json = lookup.json()
                self.assertEqual(lookup_json["name"], "সূর্যোদয় মডেল স্কুল")
                self.assertEqual(lookup_json["logo_url"], inst_data["logo_url"])
                self.assertNotIn("contact_phone", lookup_json)
                self.assertNotIn("contact_email", lookup_json)

                # Unknown code returns 404
                missing = self.client.get("/api/v1/institutions/join-code/?code=unknown-9999")
                self.assertEqual(missing.status_code, 404)

                # Head Teacher creates a class; a join_code is auto-generated for students
                ay_id = onboard.json()["academic_year"]["id"]
                class_res = self.client.post(
                    "/api/v1/classes/",
                    {
                        "name": "Class 8",
                        "code": "c8",
                        "academic_year": ay_id,
                        "sort_order": 8,
                    },
                    content_type="application/json",
                    HTTP_AUTHORIZATION=f"Bearer {head_access}",
                    HTTP_X_INSTITUTION_ID=str(inst_data["id"]),
                )
                self.assertEqual(class_res.status_code, 201)
                class_code = class_res.json()["join_code"]
                self.assertTrue(class_code)

                # Student lookup requires a class code, not a school code
                bad_student_lookup = self.client.get(
                    f"/api/v1/institutions/join-code/?code={join_code}&role=STUDENT"
                )
                self.assertEqual(bad_student_lookup.status_code, 400)
                good_student_lookup = self.client.get(
                    f"/api/v1/institutions/join-code/?code={class_code}&role=STUDENT"
                )
                self.assertEqual(good_student_lookup.status_code, 200)
                self.assertEqual(good_student_lookup.json()["class_name"], "Class 8")

                # Join as Teacher and Staff with school code, and Student with class code
                for idx, (role, name_bn, name_en) in enumerate(
                    [
                        (UserRole.STUDENT, "রাফি আহমেদ", "Rafi Ahmed"),
                        (UserRole.TEACHER, "সালমা আক্তার", "Salma Akter"),
                        (UserRole.AUTHORIZED_STAFF, "করিম মিয়া", "Karim Mia"),
                    ],
                    start=1,
                ):
                    member_phone = f"0174000013{idx}"
                    token = self._verified_token(member_phone)
                    payload = {
                        "phone_number": member_phone,
                        "pin": "2468",
                        "name": name_bn,
                        "name_bn": name_bn,
                        "name_en": name_en,
                        "verification_token": token,
                        "mode": "join",
                        "role": role,
                    }
                    if role == UserRole.STUDENT:
                        payload["class_code"] = class_code
                    else:
                        payload["institution_code"] = join_code
                    res = self.client.post(
                        "/api/v1/auth/register/",
                        payload,
                        content_type="application/json",
                    )
                    self.assertEqual(res.status_code, 201)
                    self.assertEqual(res.json()["membership"]["status"], MembershipStatus.ACTIVE)

                self.assertTrue(
                    StudentProfile.all_objects.filter(
                        institution_id=inst_data["id"], name_en="Rafi Ahmed"
                    ).exists()
                )
                self.assertTrue(
                    TeacherProfile.all_objects.filter(
                        institution_id=inst_data["id"], name_en="Salma Akter"
                    ).exists()
                )
                self.assertTrue(
                    InstitutionMembership.all_objects.filter(
                        institution_id=inst_data["id"],
                        role=UserRole.AUTHORIZED_STAFF,
                        status=MembershipStatus.ACTIVE,
                    ).exists()
                )

    def test_onboard_rejects_invalid_logo_extension(self):
        """Onboarding rejects non-image logo files."""
        from django.core.files.uploadedfile import SimpleUploadedFile

        phone = "01740000141"
        token = self._verified_token(phone)
        register_user_with_otp(
            phone_number=phone,
            pin="1357",
            name="Bad Logo Head",
            verification_token=token,
            mode="create",
            role=UserRole.HEAD_TEACHER,
        )
        head_login = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": phone, "pin": "1357"},
            content_type="application/json",
        )
        head_access = head_login.json()["access_token"]

        bad_file = SimpleUploadedFile("script.txt", b"not an image", content_type="text/plain")
        res = self.client.post(
            "/api/v1/institutions/onboard/",
            {"name": "Bad Logo School", "institution_type": "SCHOOL", "logo": bad_file},
            HTTP_AUTHORIZATION=f"Bearer {head_access}",
        )
        self.assertEqual(res.status_code, 400)

    def test_coaching_center_rejects_teacher_and_staff_join(self):
        """Coaching centers only allow Coaching Head and Student roles."""
        for role in (UserRole.TEACHER, UserRole.AUTHORIZED_STAFF):
            phone = f"0174000015{1 if role == UserRole.TEACHER else 2}"
            token = self._verified_token(phone)
            res = self.client.post(
                "/api/v1/auth/register/",
                {
                    "phone_number": phone,
                    "pin": "2468",
                    "name": "Blocked Coaching Role",
                    "verification_token": token,
                    "mode": "join",
                    "institution_code": self.coaching.code,
                    "role": role,
                },
                content_type="application/json",
            )
            self.assertEqual(res.status_code, 400)

        coaching_year = AcademicYear.objects.create(
            institution=self.coaching,
            name="2026",
            code="ay-2026",
            start_date=datetime.date(2026, 1, 1),
            end_date=datetime.date(2026, 12, 31),
            is_active=True,
        )
        coaching_batch = AcademicClass.objects.create(
            institution=self.coaching,
            academic_year=coaching_year,
            name="HSC Batch A",
            code="hsc-a",
            class_type="COACHING_BATCH",
        )
        student_phone = "01740000153"
        student_token = self._verified_token(student_phone)
        ok_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": student_phone,
                "pin": "2468",
                "name": "Coaching Student",
                "verification_token": student_token,
                "mode": "join",
                "class_code": coaching_batch.join_code,
                "role": UserRole.STUDENT,
            },
            content_type="application/json",
        )
        self.assertEqual(ok_res.status_code, 201)
        self.assertEqual(ok_res.json()["membership"]["role"], UserRole.STUDENT)

    def test_public_plans_endpoint_and_plan_required_during_onboarding(self):
        """Creating an institution requires a pricing plan whenever plans are configured."""
        from decimal import Decimal

        from apps.subscriptions.models import InstitutionPlanAssignment, Plan

        school_plan = Plan.objects.create(
            code="BASIC",
            name="School Basic",
            institution_type=InstitutionType.SCHOOL,
            price_amount=Decimal("2000.00"),
            student_limit=200,
            is_active=True,
        )
        coaching_plan = Plan.objects.create(
            code="COACHING_CENTER",
            name="Coaching Center",
            institution_type=InstitutionType.COACHING_CENTER,
            price_amount=Decimal("1200.00"),
            is_active=True,
        )

        # Public endpoint works anonymously and filters by institution_type
        public_school = self.client.get(
            "/api/v1/subscriptions/plans/public/?institution_type=SCHOOL"
        )
        self.assertEqual(public_school.status_code, 200)
        self.assertEqual([row["code"] for row in public_school.json()], ["BASIC"])

        public_coaching = self.client.get(
            "/api/v1/subscriptions/plans/public/?institution_type=COACHING_CENTER"
        )
        self.assertEqual(public_coaching.status_code, 200)
        self.assertEqual([row["code"] for row in public_coaching.json()], ["COACHING_CENTER"])
        self.assertEqual(public_coaching.json()[0]["id"], str(coaching_plan.id))

        # Registering with school creation WITHOUT a plan fails when active plans exist
        phone_no_plan = "01740000161"
        token_no_plan = self._verified_token(phone_no_plan)
        missing_plan_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": phone_no_plan,
                "pin": "1357",
                "name": "No Plan Head",
                "verification_token": token_no_plan,
                "mode": "create",
                "institution_name": "No Plan School",
                "institution_type": "SCHOOL",
                "role": "HEAD_TEACHER",
            },
            content_type="application/json",
        )
        self.assertEqual(missing_plan_res.status_code, 400)
        self.assertFalse(Institution.objects.filter(name="No Plan School").exists())

        # Registering WITH plan_id creates a PENDING school + pending payment, blocking domain access until demo payment completes
        phone_with_plan = "01740000162"
        token_with_plan = self._verified_token(phone_with_plan)
        with_plan_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": phone_with_plan,
                "pin": "1357",
                "name": "Planned Head",
                "verification_token": token_with_plan,
                "mode": "create",
                "institution_name": "Planned Model School",
                "institution_type": "SCHOOL",
                "role": "HEAD_TEACHER",
                "plan_id": str(school_plan.id),
            },
            content_type="application/json",
        )
        self.assertEqual(with_plan_res.status_code, 201)
        payload = with_plan_res.json()
        inst_payload = payload["institution"]
        self.assertTrue(inst_payload["code"])
        self.assertEqual(inst_payload["status"], "PENDING")
        self.assertTrue(payload["payment"]["required"])
        self.assertEqual(payload["payment"]["gateway"], "mock")
        self.assertFalse(
            InstitutionPlanAssignment.objects.filter(
                institution_id=inst_payload["id"], status="ACTIVE"
            ).exists()
        )

        # Unpaid institution cannot access domain APIs, join-code lookup, or code registration
        login_res = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": phone_with_plan, "pin": "1357"},
            content_type="application/json",
        )
        self.assertEqual(login_res.status_code, 200)
        head_token = login_res.json()["access_token"]
        self.assertTrue(login_res.json()["memberships"][0]["payment_required"])

        blocked_years = self.client.get(
            "/api/v1/academic-years/",
            HTTP_AUTHORIZATION=f"Bearer {head_token}",
            HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
        )
        self.assertEqual(blocked_years.status_code, 403)

        blocked_lookup = self.client.get(
            f"/api/v1/institutions/join-code/?code={inst_payload['code']}"
        )
        self.assertEqual(blocked_lookup.status_code, 404)

        pending_res = self.client.get(
            "/api/v1/subscriptions/payments/pending/",
            HTTP_AUTHORIZATION=f"Bearer {head_token}",
            HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
        )
        self.assertEqual(pending_res.status_code, 200)
        self.assertTrue(pending_res.json()["payment_required"])
        self.assertEqual(pending_res.json()["gateway"], "mock")

        from django.test import override_settings

        with override_settings(PAYMENT_GATEWAY="eps"):
            eps_demo_res = self.client.post(
                "/api/v1/subscriptions/payments/demo/confirm/",
                {
                    "reference": payload["payment"]["reference"],
                    "method": "DEMO_BKASH",
                },
                content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {head_token}",
                HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
            )
            self.assertEqual(eps_demo_res.status_code, 403)

        confirm_res = self.client.post(
            "/api/v1/subscriptions/payments/demo/confirm/",
            {
                "reference": payload["payment"]["reference"],
                "method": "DEMO_BKASH",
            },
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {head_token}",
            HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
        )
        self.assertEqual(confirm_res.status_code, 200)
        self.assertEqual(confirm_res.json()["status"], "PAID")
        self.assertEqual(confirm_res.json()["institution"]["status"], "ACTIVE")

        assignment = InstitutionPlanAssignment.objects.get(
            institution_id=inst_payload["id"], status="ACTIVE"
        )
        self.assertEqual(assignment.plan_id, school_plan.id)

        allowed_years = self.client.get(
            "/api/v1/academic-years/",
            HTTP_AUTHORIZATION=f"Bearer {head_token}",
            HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
        )
        self.assertEqual(allowed_years.status_code, 200)

        allowed_lookup = self.client.get(
            f"/api/v1/institutions/join-code/?code={inst_payload['code']}"
        )
        self.assertEqual(allowed_lookup.status_code, 200)

        # Duplicate phone rejects early on registration OTP request
        dup_otp_res = self.client.post(
            "/api/v1/auth/otp/request/",
            {"phone_number": phone_with_plan, "purpose": "REGISTRATION"},
            content_type="application/json",
        )
        self.assertEqual(dup_otp_res.status_code, 400)
        self.assertIn("already exists", dup_otp_res.json()["error"][0].lower())

        # Teacher joining with the school join code MUST verify phone OTP first
        no_otp_teacher_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": "01740000163",
                "pin": "246810",
                "name": "No OTP Teacher",
                "name_bn": "শিক্ষক",
                "name_en": "No OTP Teacher",
                "mode": "join",
                "institution_code": inst_payload["code"],
                "role": "TEACHER",
            },
            content_type="application/json",
        )
        self.assertEqual(no_otp_teacher_res.status_code, 400)

        teacher_token = self._verified_token("01740000163")
        teacher_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": "01740000163",
                "pin": "246810",
                "verification_token": teacher_token,
                "name": "OTP Teacher",
                "name_bn": "শিক্ষক",
                "name_en": "OTP Teacher",
                "mode": "join",
                "institution_code": inst_payload["code"],
                "role": "TEACHER",
            },
            content_type="application/json",
        )
        self.assertEqual(teacher_res.status_code, 201)
        self.assertEqual(teacher_res.json()["membership"]["role"], "TEACHER")
        self.assertEqual(teacher_res.json()["membership"]["status"], "ACTIVE")

        # Head Teacher creates a class to generate a student class join code
        class_res = self.client.post(
            "/api/v1/classes/",
            {"name": "Class 9", "code": "c9", "sort_order": 9},
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {head_token}",
            HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
        )
        self.assertEqual(class_res.status_code, 201)
        student_class_code = class_res.json()["join_code"]
        self.assertTrue(student_class_code)

        # Student joining with raw school code is rejected (must use class code)
        student_token = self._verified_token("01740000164")
        school_code_student_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": "01740000164",
                "pin": "741852",
                "verification_token": student_token,
                "name": "School Code Student",
                "mode": "join",
                "institution_code": inst_payload["code"],
                "role": "STUDENT",
            },
            content_type="application/json",
        )
        self.assertEqual(school_code_student_res.status_code, 400)

        # Student joining without OTP token is rejected
        no_otp_student_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": "01740000164",
                "pin": "741852",
                "name": "No OTP Student",
                "mode": "join",
                "class_code": student_class_code,
                "role": "STUDENT",
            },
            content_type="application/json",
        )
        self.assertEqual(no_otp_student_res.status_code, 400)

        # Student joining with the class code + OTP verification succeeds and auto-enrolls
        student_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": "01740000164",
                "pin": "741852",
                "verification_token": student_token,
                "name": "OTP Student",
                "name_bn": "শিক্ষার্থী",
                "name_en": "OTP Student",
                "mode": "join",
                "class_code": student_class_code,
                "role": "STUDENT",
            },
            content_type="application/json",
        )
        self.assertEqual(student_res.status_code, 201)
        self.assertEqual(student_res.json()["membership"]["role"], "STUDENT")
        self.assertEqual(student_res.json()["membership"]["status"], "ACTIVE")
        from apps.academic.models import Enrollment

        self.assertTrue(
            Enrollment.all_objects.filter(
                institution_id=inst_payload["id"],
                student_id=student_res.json()["user"]["id"],
                class_grade_id=class_res.json()["id"],
                status="ACTIVE",
            ).exists()
        )

        # Self-registration via OTP works even if caller's browser still sends an existing user's JWT/cookie
        student_jwt_token = student_res.json()["user"]
        self.assertIsNotNone(student_jwt_token)
        student_login_res = self.client.post(
            "/api/v1/auth/login/",
            {"phone_number": "01740000164", "pin": "741852"},
            content_type="application/json",
        )
        self.assertEqual(student_login_res.status_code, 200)
        stale_student_bearer = student_login_res.json()["access_token"]

        second_teacher_token = self._verified_token("01740000165")
        teacher_with_stale_cookie = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": "01740000165",
                "pin": "246810",
                "verification_token": second_teacher_token,
                "name": "Second Teacher",
                "name_bn": "দ্বিতীয় শিক্ষক",
                "name_en": "Second Teacher",
                "mode": "join",
                "institution_code": inst_payload["code"],
                "role": "TEACHER",
            },
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {stale_student_bearer}",
        )
        self.assertEqual(teacher_with_stale_cookie.status_code, 201)
        self.assertEqual(teacher_with_stale_cookie.json()["membership"]["role"], "TEACHER")

        # Creating a brand-new school as Head Teacher also works even if a stale
        # session JWT + X-Institution-ID header from an existing school is sent.
        otp_with_stale_tenant = self.client.post(
            "/api/v1/auth/otp/request/",
            {"phone_number": "01740000167", "purpose": "REGISTRATION"},
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {stale_student_bearer}",
            HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
        )
        self.assertEqual(otp_with_stale_tenant.status_code, 200)
        new_head_token = self._verified_token("01740000166")
        new_head_res = self.client.post(
            "/api/v1/auth/register/",
            {
                "phone_number": "01740000166",
                "pin": "1357",
                "verification_token": new_head_token,
                "name": "Second School Head",
                "name_bn": "দ্বিতীয় প্রধান শিক্ষক",
                "name_en": "Second School Head",
                "mode": "create",
                "institution_name": "মিরপুর দ্বিতীয় মডেল স্কুল",
                "institution_type": "SCHOOL",
                "role": "HEAD_TEACHER",
                "plan_id": str(school_plan.id),
            },
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {stale_student_bearer}",
            HTTP_X_INSTITUTION_ID=str(inst_payload["id"]),
        )
        self.assertEqual(new_head_res.status_code, 201)
        self.assertEqual(new_head_res.json()["membership"]["role"], "HEAD_TEACHER")
        self.assertNotEqual(new_head_res.json()["institution"]["id"], inst_payload["id"])
