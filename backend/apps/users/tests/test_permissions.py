"""Comprehensive authorization test suite verifying D04 Roles and Permissions Matrix (M3.5, OCE-67).

Incorporates test cases PERM-T001 through PERM-T020, object-level policies,
DRF permission classes, plan entitlements, tenant switching, and audit logging.
"""

from unittest.mock import patch

from django.test import RequestFactory, TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.institutions.context import clear_current_tenant
from apps.institutions.models import Institution, InstitutionStatus, InstitutionType
from apps.subscriptions.exceptions import EntitlementRequired
from apps.users.events import (
    log_leave_override,
    log_permission_denied,
    log_restricted_document_deleted,
)
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)
from apps.users.permissions import (
    ExamResult,
    HasInstitutionPermission,
    IsActiveTenantMember,
    IsSelfOrPrivileged,
    PermissionKey,
    PlanEntitlement,
    PrivateFile,
    RestrictedStudentDocument,
    StudentLeaveRequest,
    StudentPerformanceGraph,
    StudentRecord,
    TeacherLeaveRequest,
    get_active_membership,
    get_institution_plan,
    get_user_permissions,
    has_institution_permission,
    has_plan_entitlement,
    requires_permission,
    requires_roles,
)


class RolesAndPermissionsAuthorizationTests(TestCase):
    """Test suite executing PERM-T001 through PERM-T020 and authorization contracts."""

    def setUp(self):
        clear_current_tenant()
        self.rf = RequestFactory()
        self.client = APIClient()

        # Institutions
        self.school_a = Institution.objects.create(
            name="Agrani High School",
            code="agrani-hs",
            institution_type=InstitutionType.SCHOOL,
            settings={"plan": "BASIC"},
        )
        self.school_b = Institution.objects.create(
            name="Dhaka Collegiate School",
            code="dhaka-collegiate",
            institution_type=InstitutionType.SCHOOL,
            settings={"plan": "PREMIUM"},
        )
        self.coaching = Institution.objects.create(
            name="Apex Coaching Centre",
            code="apex-coaching",
            institution_type=InstitutionType.COACHING_CENTER,
            settings={"plan": "PREMIUM"},
        )

        # Users
        self.student_a1 = User.objects.create_user(
            phone_number="01710000001", pin="5829", name="Student A1"
        )
        self.student_a2 = User.objects.create_user(
            phone_number="01710000002", pin="5829", name="Student A2"
        )
        self.student_b = User.objects.create_user(
            phone_number="01710000003", pin="5829", name="Student B"
        )

        self.teacher_class = User.objects.create_user(
            phone_number="01710000010", pin="5829", name="Class Teacher"
        )
        self.teacher_other = User.objects.create_user(
            phone_number="01710000011", pin="5829", name="Other Teacher"
        )

        self.head_teacher = User.objects.create_user(
            phone_number="01710000020", pin="5829", name="Head Teacher"
        )
        self.auth_staff = User.objects.create_user(
            phone_number="01710000030", pin="5829", name="Authorized Staff"
        )
        self.coaching_director = User.objects.create_user(
            phone_number="01710000040", pin="5829", name="Coaching Director"
        )

        # Memberships for School A
        InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=self.student_a1,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        )
        InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=self.student_a2,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        )
        InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=self.teacher_class,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )
        InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=self.teacher_other,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )
        InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=self.head_teacher,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )
        InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=self.auth_staff,
            role=UserRole.AUTHORIZED_STAFF,
            status=MembershipStatus.ACTIVE,
        )

        # Memberships for School B
        InstitutionMembership.all_objects.create(
            institution=self.school_b,
            user=self.student_b,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        )

        # Membership for Coaching Center
        InstitutionMembership.all_objects.create(
            institution=self.coaching,
            user=self.coaching_director,
            role=UserRole.COACHING_DIRECTOR,
            status=MembershipStatus.ACTIVE,
        )

    def tearDown(self):
        clear_current_tenant()

    # =========================================================================
    # D04 Section 12 Specification Test Cases (PERM-T001 through PERM-T020)
    # =========================================================================

    def test_perm_t001_student_a_requests_student_b_private_record_denied(self):
        """PERM-T001: Student A requests Student B's private record in the same institution -> Denied."""
        record_b = StudentRecord(
            institution_id=self.school_a.id,
            student_id=self.student_a2.id,
            name="Student A2 Private Record",
        )
        # Student A1 accessing Student A2's record
        can_access = has_institution_permission(
            user=self.student_a1,
            permission=PermissionKey.STUDENT_RECORD_VIEW,
            institution=self.school_a,
            obj=record_b,
        )
        self.assertFalse(can_access)

        # Student A1 accessing Student A1's own record -> Allowed
        record_a1 = StudentRecord(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            name="Student A1 Own Record",
        )
        self.assertTrue(
            has_institution_permission(
                user=self.student_a1,
                permission=PermissionKey.STUDENT_RECORD_VIEW,
                institution=self.school_a,
                obj=record_a1,
            )
        )

    def test_perm_t002_user_institution_a_requests_institution_b_record_denied(self):
        """PERM-T002: User from Institution A requests a record belonging to Institution B -> Denied."""
        foreign_record = StudentRecord(
            institution_id=self.school_b.id,
            student_id=self.student_b.id,
            name="School B Record",
        )
        # Head Teacher of School A requesting School B's record
        can_access = has_institution_permission(
            user=self.head_teacher,
            permission=PermissionKey.STUDENT_RECORD_VIEW,
            institution=self.school_a,
            obj=foreign_record,
        )
        self.assertFalse(can_access)

    def test_perm_t003_teacher_views_student_graph_within_authorized_scope_allowed(self):
        """PERM-T003: Teacher views a student's performance graph within school-authorized scope -> Allow."""
        graph = StudentPerformanceGraph(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
        )
        can_view = has_institution_permission(
            user=self.teacher_class,
            permission=PermissionKey.STUDENT_PERFORMANCE_GRAPH_VIEW,
            institution=self.school_a,
            obj=graph,
        )
        self.assertTrue(can_view)

    def test_perm_t004_teacher_editing_marks_solely_from_graph_view_denied(self):
        """PERM-T004: Teacher attempts to edit marks solely because they can view the graph -> Denied."""
        # Teacher is authorized to view student graph (PERM-T003)
        graph = StudentPerformanceGraph(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
        )
        self.assertTrue(
            has_institution_permission(
                user=self.teacher_other,
                permission=PermissionKey.STUDENT_PERFORMANCE_GRAPH_VIEW,
                institution=self.school_a,
                obj=graph,
            )
        )

        # But attempting to enter/edit marks on an exam they are NOT authorized for is Denied
        unauthorized_exam = ExamResult(
            institution_id=self.school_a.id,
            exam_id=99,
            student_id=self.student_a1.id,
            creator_id=self.teacher_class.id,
            authorized_teacher_ids={self.teacher_class.id},  # teacher_other is NOT in scope
        )
        can_edit_marks = has_institution_permission(
            user=self.teacher_other,
            permission=PermissionKey.EXAM_MARKS_ENTER,
            institution=self.school_a,
            obj=unauthorized_exam,
        )
        self.assertFalse(can_edit_marks)

    def test_perm_t005_non_designated_teacher_deciding_student_leave_denied(self):
        """PERM-T005: Non-designated teacher attempts to decide a student's leave request -> Denied."""
        leave_request = StudentLeaveRequest(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            assigned_teacher_ids={self.teacher_class.id},  # only teacher_class is assigned
        )
        can_decide = has_institution_permission(
            user=self.teacher_other,
            permission=PermissionKey.LEAVE_STUDENT_DECIDE,
            institution=self.school_a,
            obj=leave_request,
        )
        self.assertFalse(can_decide)

    def test_perm_t006_designated_class_teacher_decides_student_leave_allowed(self):
        """PERM-T006: Designated class teacher decides a student's leave request -> Allow."""
        leave_request = StudentLeaveRequest(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            assigned_teacher_ids={self.teacher_class.id},
        )
        can_decide = has_institution_permission(
            user=self.teacher_class,
            permission=PermissionKey.LEAVE_STUDENT_DECIDE,
            institution=self.school_a,
            obj=leave_request,
        )
        self.assertTrue(can_decide)

    def test_perm_t007_head_teacher_overrides_student_leave_decision_allowed_and_audited(self):
        """PERM-T007: Head Teacher overrides a student leave decision -> Allow and audit the override."""
        leave_request = StudentLeaveRequest(
            id=42,
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            assigned_teacher_ids={self.teacher_class.id},
            status="PENDING",
        )
        # Head Teacher can override regardless of assigned class teacher
        can_override = has_institution_permission(
            user=self.head_teacher,
            permission=PermissionKey.LEAVE_STUDENT_DECIDE,
            institution=self.school_a,
            obj=leave_request,
        )
        self.assertTrue(can_override)

        # Verify audit event is emitted
        with patch("apps.users.events.logger.info") as mock_log:
            log_leave_override(
                leave_request=leave_request,
                actor=self.head_teacher,
                reason="Administrative override",
            )
            mock_log.assert_called_once()
            _, kwargs = mock_log.call_args
            extra = kwargs.get("extra", {})
            self.assertEqual(extra["event_type"], "leave.student.override")
            self.assertEqual(extra["actor"], self.head_teacher.id)
            self.assertEqual(extra["leave_request_id"], 42)

    def test_perm_t008_teacher_approving_own_teacher_leave_denied(self):
        """PERM-T008: Teacher attempts to approve their own teacher leave -> Deny."""
        # Regular teacher cannot decide teacher leave at all
        leave_req = TeacherLeaveRequest(
            institution_id=self.school_a.id,
            teacher_id=self.teacher_class.id,
        )
        self.assertFalse(
            has_institution_permission(
                user=self.teacher_class,
                permission=PermissionKey.LEAVE_TEACHER_DECIDE,
                institution=self.school_a,
                obj=leave_req,
            )
        )

        # Head Teacher attempting to approve their own teacher leave -> Strictly Denied
        ht_leave = TeacherLeaveRequest(
            institution_id=self.school_a.id,
            teacher_id=self.head_teacher.id,
        )
        can_ht_approve_own = has_institution_permission(
            user=self.head_teacher,
            permission=PermissionKey.LEAVE_TEACHER_DECIDE,
            institution=self.school_a,
            obj=ht_leave,
        )
        self.assertFalse(can_ht_approve_own)

        # Head Teacher approving another teacher's leave -> Allowed
        self.assertTrue(
            has_institution_permission(
                user=self.head_teacher,
                permission=PermissionKey.LEAVE_TEACHER_DECIDE,
                institution=self.school_a,
                obj=leave_req,
            )
        )

    def test_perm_t009_teacher_publishing_unapproved_exam_denied(self):
        """PERM-T009: Teacher attempts to publish an exam while approval is required and not granted -> Denied."""
        exam_requiring_approval = ExamResult(
            institution_id=self.school_a.id,
            exam_id=10,
            student_id=self.student_a1.id,
            creator_id=self.teacher_class.id,
            approval_required=True,
            is_approved=False,  # Not approved yet
        )
        can_publish = has_institution_permission(
            user=self.teacher_class,
            permission=PermissionKey.RESULT_PUBLISH,
            institution=self.school_a,
            obj=exam_requiring_approval,
        )
        self.assertFalse(can_publish)

        # Once approved by Head Teacher, teacher may publish
        exam_requiring_approval.is_approved = True
        self.assertTrue(
            has_institution_permission(
                user=self.teacher_class,
                permission=PermissionKey.RESULT_PUBLISH,
                institution=self.school_a,
                obj=exam_requiring_approval,
            )
        )

        # Exam not requiring approval -> direct publication allowed
        direct_exam = ExamResult(
            institution_id=self.school_a.id,
            exam_id=11,
            student_id=self.student_a1.id,
            creator_id=self.teacher_class.id,
            approval_required=False,
        )
        self.assertTrue(
            has_institution_permission(
                user=self.teacher_class,
                permission=PermissionKey.RESULT_PUBLISH,
                institution=self.school_a,
                obj=direct_exam,
            )
        )

    def test_perm_t010_student_viewing_unpublished_result_denied(self):
        """PERM-T010: Student attempts to view an unpublished result -> Denied."""
        unpublished_result = ExamResult(
            institution_id=self.school_a.id,
            exam_id=10,
            student_id=self.student_a1.id,
            creator_id=self.teacher_class.id,
            is_published=False,
        )
        can_view = has_institution_permission(
            user=self.student_a1,
            permission=PermissionKey.RESULT_VIEW_PUBLISHED,
            institution=self.school_a,
            obj=unpublished_result,
        )
        self.assertFalse(can_view)

        # Once published, student may view their own result
        unpublished_result.is_published = True
        self.assertTrue(
            has_institution_permission(
                user=self.student_a1,
                permission=PermissionKey.RESULT_VIEW_PUBLISHED,
                institution=self.school_a,
                obj=unpublished_result,
            )
        )

    def test_perm_t011_authorized_staff_views_or_uploads_restricted_document_allowed(self):
        """PERM-T011: Authorized Staff views or uploads a restricted student document -> Allow."""
        doc = RestrictedStudentDocument(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            title="Birth Certificate",
        )
        self.assertTrue(
            has_institution_permission(
                user=self.auth_staff,
                permission=PermissionKey.STUDENT_DOCUMENT_VIEW,
                institution=self.school_a,
                obj=doc,
            )
        )
        self.assertTrue(
            has_institution_permission(
                user=self.auth_staff,
                permission=PermissionKey.STUDENT_DOCUMENT_UPLOAD,
                institution=self.school_a,
                obj=doc,
            )
        )

    def test_perm_t012_authorized_staff_deleting_restricted_document_denied(self):
        """PERM-T012: Authorized Staff attempts to delete a restricted student document -> Denied."""
        doc = RestrictedStudentDocument(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            title="Disciplinary Record",
        )
        can_delete = has_institution_permission(
            user=self.auth_staff,
            permission=PermissionKey.STUDENT_DOCUMENT_DELETE,
            institution=self.school_a,
            obj=doc,
        )
        self.assertFalse(can_delete)

    def test_perm_t013_teacher_deleting_restricted_document_denied(self):
        """PERM-T013: Teacher attempts to delete a restricted student document -> Denied."""
        doc = RestrictedStudentDocument(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            title="Birth Certificate",
        )
        can_delete = has_institution_permission(
            user=self.teacher_class,
            permission=PermissionKey.STUDENT_DOCUMENT_DELETE,
            institution=self.school_a,
            obj=doc,
        )
        self.assertFalse(can_delete)

    def test_perm_t014_head_teacher_deletes_restricted_document_allowed_and_audited(self):
        """PERM-T014: Head Teacher deletes a restricted student document -> Allow and audit."""
        doc = RestrictedStudentDocument(
            id=101,
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            title="Expunged Disciplinary Record",
        )
        can_delete = has_institution_permission(
            user=self.head_teacher,
            permission=PermissionKey.STUDENT_DOCUMENT_DELETE,
            institution=self.school_a,
            obj=doc,
        )
        self.assertTrue(can_delete)

        with patch("apps.users.events.logger.info") as mock_log:
            log_restricted_document_deleted(
                document=doc,
                actor=self.head_teacher,
                reason="Court order",
            )
            mock_log.assert_called_once()
            _, kwargs = mock_log.call_args
            extra = kwargs.get("extra", {})
            self.assertEqual(extra["event_type"], "student_document.deleted")
            self.assertEqual(extra["actor"], self.head_teacher.id)
            self.assertEqual(extra["document_id"], 101)

    def test_perm_t015_basic_plan_institution_requests_premium_ai_denied(self):
        """PERM-T015: Basic-plan institution requests a Premium-only AI operation -> Denied at entitlement check."""
        # School A is on BASIC plan
        self.assertEqual(get_institution_plan(self.school_a), "BASIC")
        self.assertFalse(has_plan_entitlement(self.school_a, PlanEntitlement.AI_TOOLS))

        # Teacher has role permission for AI, but institution lacks entitlement -> Denied
        can_use_ai = has_institution_permission(
            user=self.teacher_class,
            permission=PermissionKey.AI_TOOLS_USE,
            institution=self.school_a,
        )
        self.assertFalse(can_use_ai)

        # When institution upgraded to PREMIUM, AI operation is permitted
        self.school_a.settings["plan"] = "PREMIUM"
        self.school_a.save()
        self.assertTrue(has_plan_entitlement(self.school_a, PlanEntitlement.AI_TOOLS))
        self.assertTrue(
            has_institution_permission(
                user=self.teacher_class,
                permission=PermissionKey.AI_TOOLS_USE,
                institution=self.school_a,
            )
        )

    def test_d60_ai_entitlement_required_error_contract(self):
        """D60: missing Premium AI entitlement returns the structured 403 contract."""

        class AIView:
            required_permission = PermissionKey.AI_TOOLS_USE

        permission = HasInstitutionPermission()
        request = self.rf.post("/")
        request.tenant = self.school_a
        request.user = self.teacher_class

        with self.assertRaises(EntitlementRequired) as ctx:
            permission.has_permission(request, AIView())

        payload = ctx.exception.detail
        self.assertEqual(payload["error"]["code"], "ENTITLEMENT_REQUIRED")
        self.assertEqual(payload["error"]["details"]["required_entitlement"], "ai_tools")

        # Premium coaching institution with an authorized role passes.
        request.tenant = self.coaching
        request.user = self.coaching_director
        self.assertTrue(permission.has_permission(request, AIView()))

    def test_perm_t016_user_switches_institutions_recomputes_role_and_scope(self):
        """PERM-T016: User switches from Institution A to Institution B -> Recomputes role and scope."""
        multi_user = User.objects.create_user(
            phone_number="01799999999", pin="5829", name="Multi-School Member"
        )
        # Teacher at School A
        InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=multi_user,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )
        # Student at School B
        InstitutionMembership.all_objects.create(
            institution=self.school_b,
            user=multi_user,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        )

        # Context: School A -> Teacher permissions
        perms_a = get_user_permissions(multi_user, self.school_a)
        self.assertIn(PermissionKey.ATTENDANCE_RECORD, perms_a)
        self.assertIn(PermissionKey.EXAM_CREATE, perms_a)

        # Context: School B -> Student permissions only
        perms_b = get_user_permissions(multi_user, self.school_b)
        self.assertNotIn(PermissionKey.ATTENDANCE_RECORD, perms_b)
        self.assertNotIn(PermissionKey.EXAM_CREATE, perms_b)
        self.assertIn(PermissionKey.LEAVE_STUDENT_SUBMIT, perms_b)

    def test_perm_t017_revoked_membership_denied(self):
        """PERM-T017: Revoked or inactive membership attempts API access -> Denied."""
        revoked_teacher = User.objects.create_user(
            phone_number="01788888888", pin="5829", name="Revoked Teacher"
        )
        m = InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=revoked_teacher,
            role=UserRole.TEACHER,
            status=MembershipStatus.SUSPENDED,  # Suspended membership
        )

        can_record = has_institution_permission(
            user=revoked_teacher,
            permission=PermissionKey.ATTENDANCE_RECORD,
            institution=self.school_a,
        )
        self.assertFalse(can_record)

        # Inactive membership status
        m.status = MembershipStatus.INACTIVE
        m.save()
        self.assertFalse(
            has_institution_permission(
                user=revoked_teacher,
                permission=PermissionKey.ATTENDANCE_RECORD,
                institution=self.school_a,
            )
        )

        # User account itself suspended (PERM-T017)
        revoked_teacher.status = UserStatus.SUSPENDED
        revoked_teacher.save()
        m.status = MembershipStatus.ACTIVE
        m.save()
        self.assertFalse(
            has_institution_permission(
                user=revoked_teacher,
                permission=PermissionKey.ATTENDANCE_RECORD,
                institution=self.school_a,
            )
        )

    def test_perm_t018_forged_role_or_institution_ignored(self):
        """PERM-T018: Client submits a forged role or institution ID -> Resolved from server records."""
        # Student attempting to spoof role as HEAD_TEACHER via request header or body
        # get_active_membership and has_institution_permission resolve strictly from DB
        can_spoof = has_institution_permission(
            user=self.student_a1,
            permission=PermissionKey.STUDENT_DOCUMENT_DELETE,
            institution=self.school_a,
        )
        self.assertFalse(can_spoof)

        membership = get_active_membership(self.student_a1, self.school_a)
        self.assertEqual(membership.role, UserRole.STUDENT)

    def test_perm_t019_user_guesses_private_file_url_from_another_institution_denied(self):
        """PERM-T019: User guesses a private file URL from another institution -> Deny file access."""
        private_file = PrivateFile(
            institution_id=self.school_b.id,
            file_path="private/school_b/exam_key.pdf",
        )
        # Teacher from School A attempts to access School B file
        can_access = has_institution_permission(
            user=self.teacher_class,
            permission=PermissionKey.NOTE_VIEW,
            institution=self.school_a,
            obj=private_file,
        )
        self.assertFalse(can_access)

    def test_perm_t020_coaching_director_coaching_workflow_verification(self):
        """PERM-T020: Coaching Director accesses coaching workflows; not blindly mapped to Head Teacher."""
        # Coaching Director inside Coaching Center -> Allowed coaching workflows
        self.assertTrue(
            has_institution_permission(
                user=self.coaching_director,
                permission=PermissionKey.ATTENDANCE_RECORD,
                institution=self.coaching,
            )
        )
        self.assertTrue(
            has_institution_permission(
                user=self.coaching_director,
                permission=PermissionKey.RESULT_PUBLISH,
                institution=self.coaching,
            )
        )

        # School-specific Head Teacher workflow (Class-quality review) -> Denied for Coaching Director
        self.assertFalse(
            has_institution_permission(
                user=self.coaching_director,
                permission=PermissionKey.CLASS_QUALITY_REVIEW_CREATE,
                institution=self.coaching,
            )
        )

        # Coaching Director assigned to a SCHOOL -> Incompatible role, strictly Denied
        invalid_school_membership = InstitutionMembership.all_objects.create(
            institution=self.school_a,
            user=self.coaching_director,
            role=UserRole.COACHING_DIRECTOR,
            status=MembershipStatus.ACTIVE,
        )
        self.assertFalse(
            has_institution_permission(
                user=self.coaching_director,
                permission=PermissionKey.ATTENDANCE_VIEW,
                institution=self.school_a,
            )
        )
        invalid_school_membership.delete()

    # =========================================================================
    # DRF Permission Classes Tests
    # =========================================================================

    def test_is_active_tenant_member_permission_class(self):
        """Test IsActiveTenantMember BasePermission."""
        perm = IsActiveTenantMember()

        request = self.rf.get("/")
        request.user = self.student_a1
        request.tenant = self.school_a
        self.assertTrue(perm.has_permission(request, None))

        # Foreign institution
        request.tenant = self.school_b
        self.assertFalse(perm.has_permission(request, None))

        # Anonymous user
        request.user = None
        self.assertFalse(perm.has_permission(request, None))

    def test_requires_permission_factory(self):
        """Test requires_permission dynamic permission class."""
        perm_cls = requires_permission(PermissionKey.ATTENDANCE_RECORD)
        perm_instance = perm_cls()

        # Teacher in School A
        req_teacher = self.rf.post("/")
        req_teacher.user = self.teacher_class
        req_teacher.tenant = self.school_a
        self.assertTrue(perm_instance.has_permission(req_teacher, None))

        # Student in School A -> Denied
        req_student = self.rf.post("/")
        req_student.user = self.student_a1
        req_student.tenant = self.school_a
        self.assertFalse(perm_instance.has_permission(req_student, None))

    def test_requires_roles_factory(self):
        """Test requires_roles dynamic permission class."""
        perm_cls = requires_roles(UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)
        perm = perm_cls()

        req = self.rf.get("/")
        req.user = self.head_teacher
        req.tenant = self.school_a
        self.assertTrue(perm.has_permission(req, None))

        req.user = self.teacher_class
        self.assertFalse(perm.has_permission(req, None))

    def test_is_self_or_privileged_permission_class(self):
        """Test IsSelfOrPrivileged object permission."""
        perm = IsSelfOrPrivileged()
        record_a1 = StudentRecord(institution_id=self.school_a.id, student_id=self.student_a1.id)

        # Self access
        req = self.rf.get("/")
        req.user = self.student_a1
        req.tenant = self.school_a
        self.assertTrue(perm.has_object_permission(req, None, record_a1))

        # Other student -> Denied
        req.user = self.student_a2
        self.assertFalse(perm.has_object_permission(req, None, record_a1))

        # Head Teacher -> Allowed
        req.user = self.head_teacher
        self.assertTrue(perm.has_object_permission(req, None, record_a1))

    # =========================================================================
    # MyPermissionsView API Endpoint Tests (/api/v1/auth/me/permissions/)
    # =========================================================================

    def test_my_permissions_api_endpoint(self):
        """Test /api/v1/auth/me/permissions/ returns effective permissions and entitlements."""
        self.client.force_authenticate(user=self.head_teacher)

        # Without tenant header (falls back to active primary membership)
        response = self.client.get("/api/v1/auth/me/permissions/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["institution_id"], self.school_a.id)
        self.assertEqual(data["role"], UserRole.HEAD_TEACHER)
        self.assertIn(PermissionKey.STUDENT_DOCUMENT_DELETE, data["permissions"])
        self.assertIn(PermissionKey.EXAM_CONFIG, data["permissions"])
        self.assertEqual(data["plan"], "BASIC")

        # Explicit header targeting School A
        response = self.client.get(
            "/api/v1/auth/me/permissions/",
            HTTP_X_INSTITUTION_ID=str(self.school_a.id),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["institution_id"], self.school_a.id)

        # Unauthorized institution
        response = self.client.get(
            "/api/v1/auth/me/permissions/",
            HTTP_X_INSTITUTION_ID=str(self.school_b.id),
        )
        # Blocked by TenantMiddleware or permission view
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_permission_denial_audit_logging(self):
        """Test security audit logging when permission is denied (AUTHZ-008)."""
        with patch("apps.users.events.logger.warning") as mock_warn:
            log_permission_denied(
                actor=self.student_a1,
                permission=PermissionKey.STUDENT_DOCUMENT_DELETE,
                institution=self.school_a,
                target="doc_id_101",
                reason="Role not authorized",
            )
            mock_warn.assert_called_once()
            _, kwargs = mock_warn.call_args
            extra = kwargs.get("extra", {})
            self.assertEqual(extra["event_type"], "authz.permission_denied")
            self.assertEqual(extra["actor"], self.student_a1.id)
            self.assertEqual(extra["permission"], PermissionKey.STUDENT_DOCUMENT_DELETE)

    def test_specialized_workflow_permission_classes(self):
        """Test CanDecideStudentLeave, CanDecideTeacherLeave, and CanPublishExamResult."""
        from apps.users.permissions import (
            CanDecideStudentLeave,
            CanDecideTeacherLeave,
            CanPublishExamResult,
        )

        student_leave = StudentLeaveRequest(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
            assigned_teacher_ids={self.teacher_class.id},
        )
        teacher_leave = TeacherLeaveRequest(
            institution_id=self.school_a.id,
            teacher_id=self.teacher_class.id,
        )
        exam = ExamResult(
            institution_id=self.school_a.id,
            exam_id=1,
            student_id=self.student_a1.id,
            creator_id=self.teacher_class.id,
            approval_required=False,
        )

        # CanDecideStudentLeave
        p_student_leave = CanDecideStudentLeave()
        req = self.rf.post("/")
        req.user = self.teacher_class
        req.tenant = self.school_a
        self.assertTrue(p_student_leave.has_permission(req, None))
        self.assertTrue(p_student_leave.has_object_permission(req, None, student_leave))

        req.user = self.teacher_other
        self.assertTrue(p_student_leave.has_permission(req, None))  # has base capability
        self.assertFalse(p_student_leave.has_object_permission(req, None, student_leave))

        # CanDecideTeacherLeave
        p_teacher_leave = CanDecideTeacherLeave()
        req.user = self.head_teacher
        self.assertTrue(p_teacher_leave.has_permission(req, None))
        self.assertTrue(p_teacher_leave.has_object_permission(req, None, teacher_leave))

        req.user = self.teacher_class
        self.assertFalse(p_teacher_leave.has_permission(req, None))

        # CanPublishExamResult
        p_publish = CanPublishExamResult()
        req.user = self.teacher_class
        self.assertTrue(p_publish.has_permission(req, None))
        self.assertTrue(p_publish.has_object_permission(req, None, exam))

        exam.approval_required = True
        exam.is_approved = False
        self.assertFalse(p_publish.has_object_permission(req, None, exam))

    def test_can_manage_restricted_document_permission_class(self):
        """Test CanManageRestrictedDocument across GET, POST, DELETE, and unsupported methods."""
        from apps.users.permissions import CanManageRestrictedDocument

        p_doc = CanManageRestrictedDocument()
        doc = RestrictedStudentDocument(
            institution_id=self.school_a.id,
            student_id=self.student_a1.id,
        )

        # Authorized Staff: GET and POST allowed, DELETE denied
        req_get = self.rf.get("/")
        req_get.user = self.auth_staff
        req_get.tenant = self.school_a
        self.assertTrue(p_doc.has_permission(req_get, None))
        self.assertTrue(p_doc.has_object_permission(req_get, None, doc))

        req_post = self.rf.post("/")
        req_post.user = self.auth_staff
        req_post.tenant = self.school_a
        self.assertTrue(p_doc.has_permission(req_post, None))

        req_del = self.rf.delete("/")
        req_del.user = self.auth_staff
        req_del.tenant = self.school_a
        self.assertFalse(p_doc.has_permission(req_del, None))
        self.assertFalse(p_doc.has_object_permission(req_del, None, doc))

        # Head Teacher: DELETE allowed
        req_del.user = self.head_teacher
        self.assertTrue(p_doc.has_permission(req_del, None))
        self.assertTrue(p_doc.has_object_permission(req_del, None, doc))

        # Unsupported method (e.g. PUT)
        req_put = self.rf.put("/")
        req_put.user = self.head_teacher
        req_put.tenant = self.school_a
        self.assertFalse(p_doc.has_permission(req_put, None))
        self.assertFalse(p_doc.has_object_permission(req_put, None, doc))

    def test_has_institution_permission_class_without_required_perm_raises(self):
        """Test HasInstitutionPermission raises NotImplementedError if no permission is defined."""
        perm = HasInstitutionPermission()
        req = self.rf.get("/")

        class EmptyView:
            pass

        with self.assertRaises(NotImplementedError):
            perm.has_permission(req, EmptyView())

    def test_platform_plan_manage_superuser_capability(self):
        """Test AUTHZ-010: PLAN_MANAGE is granted only to superuser/staff and isolated from roles."""
        superuser = User.objects.create_superuser(
            phone_number="01700000000", pin="5829", name="Platform Owner"
        )
        self.assertTrue(
            has_institution_permission(
                user=superuser,
                permission=PermissionKey.PLAN_MANAGE,
            )
        )

        # Head Teacher or regular user cannot manage platform plans
        self.assertFalse(
            has_institution_permission(
                user=self.head_teacher,
                permission=PermissionKey.PLAN_MANAGE,
                institution=self.school_a,
            )
        )

    def test_suspended_institution_denies_all_operations(self):
        """Test operations in a SUSPENDED institution are strictly denied."""
        self.school_a.status = InstitutionStatus.SUSPENDED
        self.school_a.save()

        can_view = has_institution_permission(
            user=self.head_teacher,
            permission=PermissionKey.STUDENT_RECORD_VIEW,
            institution=self.school_a,
        )
        self.assertFalse(can_view)

        # Restore
        self.school_a.status = InstitutionStatus.ACTIVE
        self.school_a.save()

    def test_unauthenticated_or_empty_tenant_denied(self):
        """Test unauthenticated user or missing institution denies access."""
        self.assertFalse(
            has_institution_permission(
                user=None,
                permission=PermissionKey.ATTENDANCE_VIEW,
                institution=self.school_a,
            )
        )
        self.assertFalse(
            has_institution_permission(
                user=self.student_a1,
                permission=PermissionKey.ATTENDANCE_VIEW,
                institution=None,
            )
        )

    def test_academic_scope_variations(self):
        """Test is_assigned_class_teacher and is_teacher_in_scope with various scope formats."""
        from apps.users.permissions import is_assigned_class_teacher, is_teacher_in_scope

        # Duck-typed object with callable check
        class CallableScopeObject:
            def is_assigned_teacher(self, user_id):
                return user_id == 999

            def is_authorized_teacher(self, user_id):
                return user_id == 999

        obj = CallableScopeObject()
        dummy_user = User(id=999)
        self.assertTrue(is_assigned_class_teacher(dummy_user, obj))
        self.assertTrue(is_teacher_in_scope(dummy_user, obj))

        # Academic scope passed as set
        empty_obj = object()
        self.assertTrue(is_assigned_class_teacher(dummy_user, empty_obj, academic_scope={999}))
        self.assertTrue(is_teacher_in_scope(dummy_user, empty_obj, academic_scope={999}))
        self.assertFalse(is_assigned_class_teacher(dummy_user, empty_obj, academic_scope={111}))

    def test_my_permissions_api_endpoint_without_memberships(self):
        """Test /api/v1/auth/me/permissions/ returns empty info for user without memberships."""
        lonely_user = User.objects.create_user(
            phone_number="01766666666", pin="5829", name="No Membership User"
        )
        self.client.force_authenticate(user=lonely_user)
        response = self.client.get("/api/v1/auth/me/permissions/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertIsNone(data["institution_id"])
        self.assertEqual(data["permissions"], [])
