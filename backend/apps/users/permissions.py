"""Role, permission, and object-level authorization policies (M3.5, OCE-67).

Translates D04 (Roles and Permissions Matrix v1.0) into centralized server-side
authorization checks and reusable Django REST Framework permission classes.

Key Invariants:
- AUTHZ-001: Deny by default.
- AUTHZ-002: Strict tenant isolation (all operations scoped by institution_id).
- AUTHZ-003: Role is membership-specific, not global to user.
- AUTHZ-004: Authentication is not authorization.
- AUTHZ-005: Server-side validation on every request; never rely on hidden UI controls.
- AUTHZ-006: Separate view and mutation rights (e.g. analytics view != marks edit).
- AUTHZ-007: Scope checks accompany role checks (assigned classes, subjects, periods).
- AUTHZ-008: Sensitive workflow decisions and overrides are auditable.
- AUTHZ-009: No guardian login accounts in release one.
- AUTHZ-010: Platform plan control is isolated from institution roles.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

from rest_framework.permissions import BasePermission
from rest_framework.request import Request

from apps.institutions.context import get_current_tenant_id
from apps.institutions.models import Institution, InstitutionStatus, InstitutionType
from apps.subscriptions.exceptions import EntitlementRequired
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)

logger = logging.getLogger("apps.users.permissions")


class PermissionKey(StrEnum):
    """Explicit permission actions derived from D04 Section 4 & 5."""

    # Academic & Student Information
    STUDENT_RECORD_VIEW = "student.record.view"
    STUDENT_ACADEMIC_INFO_VIEW = "student.academic_info.view"
    STUDENT_PERFORMANCE_GRAPH_VIEW = "student.performance_graph.view"
    ALL_STUDENTS_PERFORMANCE_GRAPH_VIEW = "student.all_performance_graph.view"

    # Attendance
    ATTENDANCE_VIEW = "attendance.view"
    ATTENDANCE_RECORD = "attendance.record"

    # Leave Management
    LEAVE_STUDENT_SUBMIT = "leave.student.submit"
    LEAVE_STUDENT_DECIDE = "leave.student.decide"
    LEAVE_TEACHER_SUBMIT = "leave.teacher.submit"
    LEAVE_TEACHER_DECIDE = "leave.teacher.decide"

    # Exams & Results
    EXAM_CREATE = "exam.create"
    EXAM_MARKS_ENTER = "exam.marks.enter"
    EXAM_CONFIG = "exam.config"
    EXAM_APPROVAL_DECIDE = "exam.approval.decide"
    RESULT_PUBLISH = "result.publish"
    RESULT_VIEW_PUBLISHED = "result.view_published"

    # Class Notes
    NOTE_CREATE = "note.create"
    NOTE_VIEW = "note.view"

    # Restricted Student Documents
    STUDENT_DOCUMENT_VIEW = "student_document.view"
    STUDENT_DOCUMENT_UPLOAD = "student_document.upload"
    STUDENT_DOCUMENT_DELETE = "student_document.delete"

    # Feedback & Quality Reviews
    FEEDBACK_TEACHER_SUBMIT = "feedback.teacher.submit"
    CLASS_QUALITY_REVIEW_CREATE = "class_quality_review.create"
    FEEDBACK_MODERATE = "feedback.moderate"

    # AI Tools
    AI_TOOLS_USE = "ai.tools.use"

    # Memberships & Administration
    MEMBERSHIP_MANAGE = "membership.manage"

    # Guardian Contacts & Recipient Identity (M3.6, OCE-68)
    GUARDIAN_VIEW = "guardian.view"
    GUARDIAN_MANAGE = "guardian.manage"

    # Platform Owner Subscription Plan Control (Isolated)
    PLAN_MANAGE = "plan.manage"

    # Audit Logs (M3.7, OCE-69)
    AUDIT_VIEW = "audit.view"

    # Analytics & Reports (OCE-49 / D77)
    REPORTS_VIEW = "reports.view"

    # Academic Structure & Operations (M5.1, OCE-37)
    ACADEMIC_YEAR_VIEW = "academic_year.view"
    ACADEMIC_YEAR_MANAGE = "academic_year.manage"
    CLASS_VIEW = "class.view"
    CLASS_MANAGE = "class.manage"
    HOLIDAY_VIEW = "holiday.view"
    HOLIDAY_MANAGE = "holiday.manage"
    ENROLLMENT_VIEW = "enrollment.view"
    ENROLLMENT_MANAGE = "enrollment.manage"
    ENROLLMENT_PROMOTE = "enrollment.promote"

    # Teachers & Subjects (M5.3, OCE-39 / D50)
    TEACHER_RECORD_VIEW = "teacher.record.view"
    TEACHER_RECORD_MANAGE = "teacher.record.manage"
    SUBJECT_VIEW = "subject.view"
    SUBJECT_MANAGE = "subject.manage"


class PlanEntitlement(StrEnum):
    """Subscription entitlements independent of role permissions (D04 Section 9)."""

    RESULT_SMS = "result_sms"
    MONTHLY_ATTENDANCE_REPORT = "monthly_attendance_report"
    IMMEDIATE_ABSENCE_SMS = "immediate_absence_sms"
    AI_TOOLS = "ai_tools"
    PUSH_NOTIFICATIONS = "push_notifications"
    EMAIL_NOTIFICATIONS = "email_notifications"


# Plan Entitlement Registry mapping standard plans to entitlements
PLAN_ENTITLEMENTS: dict[str, set[str]] = {
    "BASIC": {
        PlanEntitlement.RESULT_SMS,
        PlanEntitlement.MONTHLY_ATTENDANCE_REPORT,
        PlanEntitlement.PUSH_NOTIFICATIONS,
        PlanEntitlement.EMAIL_NOTIFICATIONS,
    },
    "STANDARD": {
        PlanEntitlement.RESULT_SMS,
        PlanEntitlement.MONTHLY_ATTENDANCE_REPORT,
        PlanEntitlement.PUSH_NOTIFICATIONS,
        PlanEntitlement.EMAIL_NOTIFICATIONS,
    },
    "PREMIUM": {
        PlanEntitlement.RESULT_SMS,
        PlanEntitlement.MONTHLY_ATTENDANCE_REPORT,
        PlanEntitlement.IMMEDIATE_ABSENCE_SMS,
        PlanEntitlement.AI_TOOLS,
        PlanEntitlement.PUSH_NOTIFICATIONS,
        PlanEntitlement.EMAIL_NOTIFICATIONS,
    },
}

# Permissions that require a specific plan entitlement
PERMISSION_ENTITLEMENT_REQUIREMENTS: dict[str, str] = {
    PermissionKey.AI_TOOLS_USE: PlanEntitlement.AI_TOOLS,
}

# Role Capabilities Matrix (D04 Section 5)
# Conservative baseline: Only YES and explicitly approved SCOPED permissions are granted.
ROLE_PERMISSIONS: dict[str, set[str]] = {
    UserRole.STUDENT: {
        PermissionKey.STUDENT_RECORD_VIEW,  # Own record only
        PermissionKey.STUDENT_ACADEMIC_INFO_VIEW,  # Own information only
        PermissionKey.STUDENT_PERFORMANCE_GRAPH_VIEW,  # Own graph only
        PermissionKey.ATTENDANCE_VIEW,  # Own attendance only
        PermissionKey.LEAVE_STUDENT_SUBMIT,  # Own leave only
        PermissionKey.RESULT_VIEW_PUBLISHED,  # Own published results only
        PermissionKey.NOTE_VIEW,  # Permitted class notes only
        PermissionKey.FEEDBACK_TEACHER_SUBMIT,  # Own teacher feedback
        PermissionKey.GUARDIAN_VIEW,  # Own guardian contacts only
        PermissionKey.ACADEMIC_YEAR_VIEW,  # View current academic year
        PermissionKey.CLASS_VIEW,  # View enrolled class/batch
        PermissionKey.HOLIDAY_VIEW,  # View institution holiday calendar
        PermissionKey.ENROLLMENT_VIEW,  # View own enrollment history
    },
    UserRole.TEACHER: {
        PermissionKey.STUDENT_RECORD_VIEW,  # Scoped to assigned classes/students
        PermissionKey.STUDENT_PERFORMANCE_GRAPH_VIEW,  # Scoped performance graph view
        PermissionKey.ALL_STUDENTS_PERFORMANCE_GRAPH_VIEW,  # School-authorized graph view
        PermissionKey.ATTENDANCE_VIEW,  # Scoped attendance
        PermissionKey.ATTENDANCE_RECORD,  # Scoped period-wise attendance
        PermissionKey.LEAVE_STUDENT_DECIDE,  # Designated class teacher only
        PermissionKey.LEAVE_TEACHER_SUBMIT,  # Own leave application
        PermissionKey.EXAM_CREATE,  # Own exam / authorized scope
        PermissionKey.EXAM_MARKS_ENTER,  # Authorized scope
        PermissionKey.RESULT_PUBLISH,  # Direct or approved publication
        PermissionKey.RESULT_VIEW_PUBLISHED,  # Scoped published results
        PermissionKey.NOTE_CREATE,  # Scoped notes creation
        PermissionKey.NOTE_VIEW,  # Scoped notes view
        PermissionKey.AI_TOOLS_USE,  # Premium plan entitlement required
        PermissionKey.GUARDIAN_VIEW,  # View student guardian contacts
        PermissionKey.ACADEMIC_YEAR_VIEW,  # View academic years
        PermissionKey.CLASS_VIEW,  # View school classes / batches
        PermissionKey.HOLIDAY_VIEW,  # View institution holiday calendar
        PermissionKey.ENROLLMENT_VIEW,  # View institution student enrollments
        PermissionKey.TEACHER_RECORD_VIEW,  # Read-only faculty directory (OCE-39 / D50)
        PermissionKey.SUBJECT_VIEW,  # View institution subject catalogue
    },
    UserRole.HEAD_TEACHER: {
        PermissionKey.STUDENT_RECORD_VIEW,  # School-wide view
        PermissionKey.STUDENT_ACADEMIC_INFO_VIEW,  # School-wide view
        PermissionKey.ATTENDANCE_VIEW,  # School-wide attendance
        PermissionKey.ATTENDANCE_RECORD,  # Record/correct attendance with oversight (D69)
        PermissionKey.LEAVE_STUDENT_DECIDE,  # Head Teacher override / decision
        PermissionKey.LEAVE_TEACHER_DECIDE,  # Teacher leave decision (excluding own)
        PermissionKey.EXAM_CREATE,  # Create/view exams with oversight (D70)
        PermissionKey.EXAM_CONFIG,  # Configure exam types & approval rules
        PermissionKey.EXAM_APPROVAL_DECIDE,  # Approve or reject exam results
        PermissionKey.RESULT_PUBLISH,  # Direct school-wide result publication
        PermissionKey.RESULT_VIEW_PUBLISHED,  # School-wide result view
        PermissionKey.NOTE_CREATE,  # Create/upload class notes (D44, OCE-47)
        PermissionKey.NOTE_VIEW,  # School-wide note view
        PermissionKey.STUDENT_DOCUMENT_VIEW,  # View restricted documents
        PermissionKey.STUDENT_DOCUMENT_UPLOAD,  # Upload restricted documents
        PermissionKey.STUDENT_DOCUMENT_DELETE,  # Delete restricted documents
        PermissionKey.CLASS_QUALITY_REVIEW_CREATE,  # Class-quality review
        PermissionKey.FEEDBACK_MODERATE,  # Moderate student feedback (D74)
        PermissionKey.AI_TOOLS_USE,  # Premium plan entitlement required
        PermissionKey.MEMBERSHIP_MANAGE,  # Approve/reject memberships (DEC-07)
        PermissionKey.GUARDIAN_VIEW,  # School-wide guardian contacts view
        PermissionKey.GUARDIAN_MANAGE,  # Manage school guardian contacts
        PermissionKey.AUDIT_VIEW,  # View institution audit logs (M3.7, OCE-69)
        PermissionKey.REPORTS_VIEW,  # Institution reports/analytics (D77)
        PermissionKey.ACADEMIC_YEAR_VIEW,  # School academic years view
        PermissionKey.ACADEMIC_YEAR_MANAGE,  # School academic years management
        PermissionKey.CLASS_VIEW,  # School classes view
        PermissionKey.CLASS_MANAGE,  # School classes management
        PermissionKey.HOLIDAY_VIEW,  # School holiday calendar view
        PermissionKey.HOLIDAY_MANAGE,  # School holiday calendar management
        PermissionKey.ENROLLMENT_VIEW,  # School student enrollments view
        PermissionKey.ENROLLMENT_MANAGE,  # School student enrollments management
        PermissionKey.ENROLLMENT_PROMOTE,  # School student promotions
        PermissionKey.TEACHER_RECORD_VIEW,  # School-wide faculty directory (OCE-39 / D50)
        PermissionKey.TEACHER_RECORD_MANAGE,  # Manage teacher profiles and assignments
        PermissionKey.SUBJECT_VIEW,  # School subject catalogue view
        PermissionKey.SUBJECT_MANAGE,  # School subject catalogue management
    },
    UserRole.COACHING_DIRECTOR: {
        PermissionKey.STUDENT_RECORD_VIEW,  # Coaching-center scope
        PermissionKey.STUDENT_ACADEMIC_INFO_VIEW,  # Coaching-center scope
        PermissionKey.ATTENDANCE_VIEW,  # Coaching-center attendance
        PermissionKey.ATTENDANCE_RECORD,  # Record attendance
        PermissionKey.EXAM_CREATE,  # Create coaching exams
        PermissionKey.EXAM_MARKS_ENTER,  # Enter coaching exam marks
        PermissionKey.RESULT_PUBLISH,  # Publish coaching results
        PermissionKey.RESULT_VIEW_PUBLISHED,  # View published results
        PermissionKey.NOTE_CREATE,  # Create coaching notes
        PermissionKey.NOTE_VIEW,  # View coaching notes
        PermissionKey.EXAM_CONFIG,  # Configure coaching exam types (D70)
        PermissionKey.LEAVE_STUDENT_DECIDE,  # Decide student leave (D72)
        PermissionKey.LEAVE_TEACHER_DECIDE,  # Decide teacher leave (D72)
        PermissionKey.AI_TOOLS_USE,  # Premium plan entitlement required
        PermissionKey.MEMBERSHIP_MANAGE,  # Manage coaching center memberships
        PermissionKey.GUARDIAN_VIEW,  # Coaching-wide guardian contacts view
        PermissionKey.GUARDIAN_MANAGE,  # Manage coaching guardian contacts
        PermissionKey.AUDIT_VIEW,  # View coaching audit logs (M3.7, OCE-69)
        PermissionKey.REPORTS_VIEW,  # Coaching reports/analytics (D77)
        PermissionKey.ACADEMIC_YEAR_VIEW,  # Coaching academic years view
        PermissionKey.ACADEMIC_YEAR_MANAGE,  # Coaching academic years management
        PermissionKey.CLASS_VIEW,  # Coaching batches view
        PermissionKey.CLASS_MANAGE,  # Coaching batches management
        PermissionKey.HOLIDAY_VIEW,  # Coaching holiday calendar view
        PermissionKey.HOLIDAY_MANAGE,  # Coaching holiday calendar management
        PermissionKey.ENROLLMENT_VIEW,  # Coaching student enrollments view
        PermissionKey.ENROLLMENT_MANAGE,  # Coaching student enrollments management
        PermissionKey.ENROLLMENT_PROMOTE,  # Coaching student promotions
        PermissionKey.TEACHER_RECORD_VIEW,  # Coaching faculty directory (OCE-39 / D50)
        PermissionKey.TEACHER_RECORD_MANAGE,  # Manage coaching teacher profiles
        PermissionKey.SUBJECT_VIEW,  # Coaching subject catalogue view
        PermissionKey.SUBJECT_MANAGE,  # Coaching subject catalogue management
    },
    UserRole.AUTHORIZED_STAFF: {
        PermissionKey.STUDENT_DOCUMENT_VIEW,  # Confirmed: view restricted documents
        PermissionKey.STUDENT_DOCUMENT_UPLOAD,  # Confirmed: upload restricted documents
        PermissionKey.ATTENDANCE_VIEW,  # Read-only daily attendance sheet (D04 staff scope)
        PermissionKey.MEMBERSHIP_MANAGE,  # Confirmed: approve/reject memberships (DEC-07)
        PermissionKey.GUARDIAN_VIEW,  # Confirmed: view guardian contacts
        PermissionKey.GUARDIAN_MANAGE,  # Confirmed: manage guardian contacts
        PermissionKey.AUDIT_VIEW,  # View institution audit logs (M3.7, OCE-69)
        PermissionKey.ACADEMIC_YEAR_VIEW,  # View academic years
        PermissionKey.CLASS_VIEW,  # View school classes
        PermissionKey.HOLIDAY_VIEW,  # View holiday calendar
        PermissionKey.ENROLLMENT_VIEW,  # View student enrollments
        PermissionKey.TEACHER_RECORD_VIEW,  # View faculty directory (OCE-39 / D50)
        PermissionKey.TEACHER_RECORD_MANAGE,  # Manage teacher records (OCE-39 AC)
        PermissionKey.SUBJECT_VIEW,  # View subject catalogue
        PermissionKey.SUBJECT_MANAGE,  # Manage subject catalogue
        # Note: Delete restricted documents is strictly NO for Authorized Staff (PERM-T012)
        # All other capabilities remain OPEN -> Denied by default (AUTHZ-001)
    },
}

# Institution type constraints on roles (D04 Section 3, 7.1, 7.2)
ALLOWED_INSTITUTION_ROLES: dict[str, set[str]] = {
    InstitutionType.SCHOOL: {
        UserRole.STUDENT,
        UserRole.TEACHER,
        UserRole.HEAD_TEACHER,
        UserRole.AUTHORIZED_STAFF,
    },
    InstitutionType.COACHING_CENTER: {
        UserRole.STUDENT,
        UserRole.TEACHER,
        UserRole.COACHING_DIRECTOR,
    },
}


# =============================================================================
# Domain Contracts & Objects for Object-Level Authorization (M3.5 Shared Models)
# =============================================================================


@dataclass
class StudentLeaveRequest:
    """Represents a student leave request for object-level policy evaluation."""

    institution_id: int
    student_id: int
    assigned_teacher_ids: set[int] = field(default_factory=set)
    id: int = 1
    status: str = "PENDING"
    decided_by_id: int | None = None
    reason: str = ""

    def is_assigned_teacher(self, user_id: int) -> bool:
        return user_id in self.assigned_teacher_ids


@dataclass
class TeacherLeaveRequest:
    """Represents a teacher leave request for object-level policy evaluation."""

    institution_id: int
    teacher_id: int
    id: int = 1
    status: str = "PENDING"
    decided_by_id: int | None = None
    reason: str = ""


@dataclass
class ExamResult:
    """Represents exam results for publication and access evaluation."""

    institution_id: int
    exam_id: int
    student_id: int
    creator_id: int
    approval_required: bool = False
    is_approved: bool = False
    is_published: bool = False
    authorized_teacher_ids: set[int] = field(default_factory=set)
    marks: float = 0.0


@dataclass
class RestrictedStudentDocument:
    """Represents a sensitive student document (e.g. birth cert, disciplinary record)."""

    institution_id: int
    student_id: int
    id: int = 1
    title: str = ""
    file_path: str = ""
    uploaded_by_id: int | None = None
    is_restricted: bool = True


@dataclass
class StudentRecord:
    """Represents a student profile / academic record."""

    institution_id: int
    student_id: int
    id: int = 1
    name: str = ""
    authorized_teacher_ids: set[int] = field(default_factory=set)


@dataclass
class StudentPerformanceGraph:
    """Represents student performance analytics data."""

    institution_id: int
    student_id: int
    authorized_teacher_ids: set[int] = field(default_factory=set)


@dataclass
class PrivateFile:
    """Represents a private file path scoped to an institution."""

    institution_id: int
    file_path: str


# =============================================================================
# Plan Entitlement Resolution Helpers
# =============================================================================

_SUBSCRIPTION_CACHE_MISSING = object()


def _active_subscription_assignment(institution: Institution | None):
    """Return the active DB plan assignment, memoised per institution instance."""
    if not institution or not getattr(institution, "id", None):
        return None

    cached = getattr(institution, "_subscription_assignment_cache", _SUBSCRIPTION_CACHE_MISSING)
    if cached is not _SUBSCRIPTION_CACHE_MISSING:
        return cached

    from apps.subscriptions.models import InstitutionPlanAssignment

    assignment = (
        InstitutionPlanAssignment.objects.filter(
            institution_id=institution.id,
            status="ACTIVE",
        )
        .select_related("plan")
        .first()
    )
    institution._subscription_assignment_cache = assignment  # type: ignore[attr-defined]
    return assignment


def invalidate_subscription_cache(institution: Institution | None) -> None:
    """Drop per-request subscription memoisation after an owner write."""
    if not institution:
        return
    for attribute in ("_subscription_assignment_cache", "_subscription_entitlements_cache"):
        if hasattr(institution, attribute):
            delattr(institution, attribute)


def get_institution_plan(institution: Institution | None) -> str:
    """Return the assigned plan code, falling back to legacy settings (D55-D66)."""
    assignment = _active_subscription_assignment(institution)
    if assignment is not None:
        return assignment.plan.code

    if (
        not institution
        or not hasattr(institution, "settings")
        or not isinstance(institution.settings, dict)
    ):
        return "BASIC"
    return str(institution.settings.get("plan", "BASIC")).upper()


def get_institution_entitlements(institution: Institution | None) -> set[str]:
    """Resolve active plan entitlements, preferring the database assignment."""
    from apps.subscriptions.constants import MANDATORY_ENTITLEMENTS

    assignment = _active_subscription_assignment(institution)
    if assignment is not None:
        cached = getattr(
            institution, "_subscription_entitlements_cache", _SUBSCRIPTION_CACHE_MISSING
        )
        if cached is not _SUBSCRIPTION_CACHE_MISSING:
            return set(cached)

        enabled = {
            grant.entitlement.code
            for grant in assignment.plan.entitlement_grants.filter(enabled=True).select_related(
                "entitlement"
            )
        }
        resolved = enabled | set(MANDATORY_ENTITLEMENTS)
        institution._subscription_entitlements_cache = frozenset(resolved)  # type: ignore[attr-defined]
        return resolved

    if (
        not institution
        or not hasattr(institution, "settings")
        or not isinstance(institution.settings, dict)
    ):
        return {e.value for e in PLAN_ENTITLEMENTS["BASIC"]}

    # Custom explicit entitlement list in settings overrides defaults
    custom = institution.settings.get("entitlements")
    if custom is not None and isinstance(custom, list | set | tuple):
        return {str(item) for item in custom} | set(MANDATORY_ENTITLEMENTS)

    plan = get_institution_plan(institution)
    plan_set = PLAN_ENTITLEMENTS.get(plan, PLAN_ENTITLEMENTS["BASIC"])
    return {e.value for e in plan_set} | set(MANDATORY_ENTITLEMENTS)


def has_plan_entitlement(
    institution: Institution | None, entitlement: str | PlanEntitlement
) -> bool:
    """Check if the institution subscription includes a given entitlement (D04 Section 9)."""
    entitlement_val = entitlement.value if hasattr(entitlement, "value") else str(entitlement)
    return entitlement_val in get_institution_entitlements(institution)


# =============================================================================
# Membership and Permission Resolution
# =============================================================================


def get_active_membership(
    user: User | None, institution: Institution | None
) -> InstitutionMembership | None:
    """Resolve active institution membership for user in the given institution context.

    Enforces server-side authority: Never trusts client-forged roles (AUTHZ-003, PERM-T018).
    """
    if not user or not getattr(user, "is_authenticated", False):
        return None
    if not institution or not getattr(institution, "id", None):
        return None

    # Inactive or suspended user accounts are denied (PERM-T017)
    if getattr(user, "status", None) != UserStatus.ACTIVE or not getattr(user, "is_active", True):
        return None

    return InstitutionMembership.all_objects.filter(
        user=user,
        institution=institution,
        status=MembershipStatus.ACTIVE,
    ).first()


def get_user_permissions(user: User | None, institution: Institution | None) -> set[str]:
    """Return effective permission keys for user in institution context."""
    membership = get_active_membership(user, institution)
    if not membership:
        return set()

    # Check institution type compatibility
    allowed_roles = ALLOWED_INSTITUTION_ROLES.get(institution.institution_type, set())
    if membership.role not in allowed_roles:
        return set()

    base_permissions = ROLE_PERMISSIONS.get(membership.role, set())

    # Filter out permissions whose plan entitlement requirements are not satisfied
    effective_permissions = set()
    for perm in base_permissions:
        req_entitlement = PERMISSION_ENTITLEMENT_REQUIREMENTS.get(perm)
        if req_entitlement and not has_plan_entitlement(institution, req_entitlement):
            continue
        effective_permissions.add(perm)

    return effective_permissions


# =============================================================================
# Scope & Object Authorization Checks
# =============================================================================


def check_object_tenant_isolation(obj: Any, institution: Institution) -> bool:
    """Verify object belongs to the active tenant (AUTHZ-002, PERM-004, PERM-T002)."""
    if obj is None or institution is None:
        return True

    obj_inst_id = None
    if hasattr(obj, "institution_id") and obj.institution_id is not None:
        obj_inst_id = int(obj.institution_id)
    elif hasattr(obj, "institution") and obj.institution is not None:
        inst_val = obj.institution
        obj_inst_id = int(getattr(inst_val, "id", inst_val))

    if obj_inst_id is not None and obj_inst_id != int(institution.id):
        return False

    return True


def is_assigned_class_teacher(user: User, obj: Any, academic_scope: Any = None) -> bool:
    """Check if teacher is an assigned class teacher for the student/class (D04 Section 6.1)."""
    user_id = getattr(user, "id", None)
    if not user_id:
        return False

    if hasattr(obj, "assigned_teacher_ids"):
        return user_id in obj.assigned_teacher_ids
    if hasattr(obj, "assigned_teacher_id") and obj.assigned_teacher_id is not None:
        return int(obj.assigned_teacher_id) == int(user_id)
    if hasattr(obj, "is_assigned_teacher") and callable(obj.is_assigned_teacher):
        return bool(obj.is_assigned_teacher(user_id))

    if academic_scope is not None:
        if isinstance(academic_scope, set | list | tuple):
            return user_id in academic_scope
        if hasattr(academic_scope, "assigned_teacher_ids"):
            return user_id in academic_scope.assigned_teacher_ids

    return False


def is_teacher_in_scope(user: User, obj: Any, academic_scope: Any = None) -> bool:
    """Check if teacher is within authorized academic scope for an exam, note, or student."""
    user_id = getattr(user, "id", None)
    if not user_id:
        return False

    if hasattr(obj, "teacher_id") and obj.teacher_id is not None:
        return int(obj.teacher_id) == int(user_id)
    if hasattr(obj, "creator_id") and obj.creator_id is not None:
        return int(obj.creator_id) == int(user_id)
    if hasattr(obj, "authorized_teacher_ids") and obj.authorized_teacher_ids:
        return user_id in obj.authorized_teacher_ids
    if hasattr(obj, "is_authorized_teacher") and callable(obj.is_authorized_teacher):
        return bool(obj.is_authorized_teacher(user_id))

    if academic_scope is not None:
        if isinstance(academic_scope, set | list | tuple):
            return user_id in academic_scope
        if hasattr(academic_scope, "teacher_ids"):
            return user_id in academic_scope.teacher_ids

    # By default, teacher belongs to this school/coaching and object has no restricting list
    return True


# =============================================================================
# Central Authorization Policy Evaluator
# =============================================================================


def has_institution_permission(
    user: User | None,
    permission: str | PermissionKey,
    institution: Institution | None = None,
    obj: Any = None,
    academic_scope: Any = None,
    check_entitlement: bool = True,
) -> bool:
    """Central server-side permission evaluator enforcing D04 authorization rules.

    Evaluates:
    1. Authentication & user status (active only).
    2. Platform owner plan control isolation (AUTHZ-010).
    3. Active institution membership (AUTHZ-002, AUTHZ-003, AUTHZ-004).
    4. Institution type vs role compatibility (D04 Section 7).
    5. Tenant isolation on target object (PERM-T002, PERM-004).
    6. Subscription plan entitlement (D04 Section 9, PERM-T015).
    7. Base role capabilities (D04 Section 5).
    8. Object-level and workflow specific rules (D04 Section 6).
    """
    perm_str = permission.value if hasattr(permission, "value") else str(permission)

    # 1. Deny by default: unauthenticated or invalid user
    if not user or not getattr(user, "is_authenticated", False):
        return False

    if getattr(user, "status", None) != UserStatus.ACTIVE or not getattr(user, "is_active", True):
        return False

    # 2. Platform Owner plan control capability (AUTHZ-010, D04 Section 8)
    if perm_str == PermissionKey.PLAN_MANAGE:
        return bool(getattr(user, "is_superuser", False) or getattr(user, "is_staff", False))

    # 3. Resolve institution context
    if institution is None:
        active_tenant_id = get_current_tenant_id()
        if active_tenant_id:
            institution = Institution.objects.filter(id=active_tenant_id).first()

    if not institution or not getattr(institution, "id", None):
        return False

    # Inactive or suspended institutions deny all standard operations
    if institution.status != InstitutionStatus.ACTIVE:
        return False

    # 4. Resolve active server-side membership (PERM-T017, PERM-T018)
    membership = get_active_membership(user, institution)
    if not membership:
        return False

    role = membership.role

    # Verify role compatibility with institution type (D04 Section 7.1, 7.2, PERM-T020)
    allowed_roles = ALLOWED_INSTITUTION_ROLES.get(institution.institution_type, set())
    if role not in allowed_roles:
        return False

    # 5. Object-level tenant isolation check (AUTHZ-002, PERM-T002, PERM-T019)
    if obj is not None and not check_object_tenant_isolation(obj, institution):
        return False

    # 6. Check plan entitlement requirement (D04 Section 9, PERM-T015)
    req_entitlement = PERMISSION_ENTITLEMENT_REQUIREMENTS.get(perm_str)
    if (
        check_entitlement
        and req_entitlement
        and not has_plan_entitlement(institution, req_entitlement)
    ):
        return False

    # 7. Check role capability matrix (D04 Section 5)
    role_allowed_perms = ROLE_PERMISSIONS.get(role, set())
    if perm_str not in role_allowed_perms:
        return False

    # If no specific object is targeted, base capability suffices for view-level permission
    if obj is None:
        return True

    # 8. Workflow-Specific Object-Level Policy Checks (D04 Section 6)

    # 8.1 Student Leave Decision (D04 Section 6.1, PERM-T005, PERM-T006, PERM-T007)
    if perm_str == PermissionKey.LEAVE_STUDENT_DECIDE:
        if role == UserRole.HEAD_TEACHER:
            # Head Teacher may always override/decide student leave
            return True
        if role == UserRole.TEACHER:
            # Only assigned class teacher may decide
            return is_assigned_class_teacher(user, obj, academic_scope)
        return False

    # 8.2 Teacher Leave Decision (D04 Section 6.2, PERM-T008)
    if perm_str == PermissionKey.LEAVE_TEACHER_DECIDE:
        if role == UserRole.HEAD_TEACHER:
            # Head Teacher decides; but a teacher CANNOT approve their own leave (PERM-T008)
            teacher_id = getattr(obj, "teacher_id", None) or getattr(obj, "user_id", None)
            if teacher_id is not None and int(teacher_id) == int(user.id):
                return False
            return True
        return False

    # 8.3 Exam Result Publication (D04 Section 6.3, PERM-T009)
    if perm_str == PermissionKey.RESULT_PUBLISH:
        if role == UserRole.HEAD_TEACHER:
            return True
        if role == UserRole.TEACHER:
            # Direct publication permitted only if approval is not required or already approved
            approval_required = getattr(obj, "approval_required", False)
            is_approved = getattr(obj, "is_approved", False)
            if approval_required and not is_approved:
                return False
            return is_teacher_in_scope(user, obj, academic_scope)
        if role == UserRole.COACHING_DIRECTOR:
            return True
        return False

    # 8.4 Viewing Published Results (D04 Section 6.3, PERM-T001, PERM-T010)
    if perm_str == PermissionKey.RESULT_VIEW_PUBLISHED:
        is_published = getattr(obj, "is_published", False)
        if not is_published:
            # Student can NEVER view unpublished results (PERM-T010)
            if role == UserRole.STUDENT:
                return False
            return role in (UserRole.TEACHER, UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)

        # Published results
        if role == UserRole.STUDENT:
            # Student can only view their own result (PERM-T001)
            student_id = getattr(obj, "student_id", None) or getattr(obj, "user_id", None)
            return student_id is not None and int(student_id) == int(user.id)
        if role == UserRole.TEACHER:
            return is_teacher_in_scope(user, obj, academic_scope)
        return True

    # 8.5 Restricted Student Documents (D04 Section 6.4, PERM-T011, PERM-T012, PERM-T013, PERM-T014)
    if perm_str == PermissionKey.STUDENT_DOCUMENT_VIEW:
        return role in (UserRole.HEAD_TEACHER, UserRole.AUTHORIZED_STAFF)

    if perm_str == PermissionKey.STUDENT_DOCUMENT_UPLOAD:
        return role in (UserRole.HEAD_TEACHER, UserRole.AUTHORIZED_STAFF)

    if perm_str == PermissionKey.STUDENT_DOCUMENT_DELETE:
        # Head Teacher: YES (PERM-T014); Authorized Staff: NO (PERM-T012); Teacher: NO (PERM-T013)
        return role == UserRole.HEAD_TEACHER

    # 8.6 Student Academic Records & Performance Graph (D04 Section 6.5, PERM-T001, PERM-T003, PERM-T004)
    if perm_str in (
        PermissionKey.STUDENT_RECORD_VIEW,
        PermissionKey.STUDENT_ACADEMIC_INFO_VIEW,
        PermissionKey.STUDENT_PERFORMANCE_GRAPH_VIEW,
        PermissionKey.ATTENDANCE_VIEW,
    ):
        if role == UserRole.STUDENT:
            # Student can only view their own private record (PERM-T001)
            student_id = getattr(obj, "student_id", None) or getattr(obj, "user_id", None)
            return student_id is not None and int(student_id) == int(user.id)
        if role == UserRole.TEACHER:
            # Teacher has school-authorized graph view (PERM-T003), but this does NOT grant marks editing (PERM-T004)
            return is_teacher_in_scope(user, obj, academic_scope)
        return role in (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)

    # 8.7 Exam Marks Entry (D04 Section 6.3, PERM-T004)
    if perm_str == PermissionKey.EXAM_MARKS_ENTER:
        if role == UserRole.TEACHER:
            return is_teacher_in_scope(user, obj, academic_scope)
        return role in (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR)

    # 8.8 Guardian Contact Access & Management (M3.6, OCE-68, AUTHZ-009)
    if perm_str == PermissionKey.GUARDIAN_VIEW:
        if role == UserRole.STUDENT:
            from apps.users.models import Guardian, StudentGuardian

            if isinstance(obj, StudentGuardian):
                return int(obj.student_id) == int(user.id)
            if isinstance(obj, Guardian):
                return StudentGuardian.objects.filter(
                    institution=institution, student=user, guardian=obj
                ).exists()
            if isinstance(obj, User):
                return int(obj.id) == int(user.id)
            if hasattr(obj, "student_id") and obj.student_id is not None:
                return int(obj.student_id) == int(user.id)
            return False
        return True

    if perm_str == PermissionKey.GUARDIAN_MANAGE:
        return role in (
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
            UserRole.AUTHORIZED_STAFF,
        )

    # 8.9 Academic Structure & Enrollment (M5.1, OCE-37)
    if perm_str == PermissionKey.ENROLLMENT_VIEW:
        if role == UserRole.STUDENT:
            student_id = getattr(obj, "student_id", None) or getattr(obj, "user_id", None)
            return student_id is not None and int(student_id) == int(user.id)
        return True

    return True


# =============================================================================
# Django REST Framework Permission Classes
# =============================================================================


class IsActiveTenantMember(BasePermission):
    """Verifies that the request user has an active membership in request.tenant."""

    def has_permission(self, request: Request, view: Any) -> bool:
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        if not user or not user.is_authenticated or not tenant:
            return False
        return bool(get_active_membership(user, tenant))


class HasInstitutionPermission(BasePermission):
    """Enforces server-side action permissions scoped to the active tenant."""

    required_permission: PermissionKey | str | None = None

    def get_required_permission(self, request: Request, view: Any) -> str | PermissionKey:
        if self.required_permission:
            return self.required_permission
        method_map = getattr(view, "method_permissions", None)
        if method_map and request.method in method_map:
            return method_map[request.method]
        view_perm = getattr(view, "required_permission", None)
        if view_perm:
            return view_perm
        raise NotImplementedError(f"{view.__class__.__name__} must specify `required_permission`.")

    def _check(self, request: Request, view: Any, obj: Any = None) -> bool:
        perm = self.get_required_permission(request, view)
        perm_str = perm.value if hasattr(perm, "value") else str(perm)
        tenant = getattr(request, "tenant", None)

        # Evaluate all non-entitlement rules first so unauthorized users receive a
        # generic denial rather than an entitlement hint.
        if not has_institution_permission(
            request.user, perm, tenant, obj=obj, check_entitlement=False
        ):
            return False

        required_entitlement = PERMISSION_ENTITLEMENT_REQUIREMENTS.get(perm_str)
        if required_entitlement and not has_plan_entitlement(tenant, required_entitlement):
            raise EntitlementRequired(required_entitlement)
        return True

    def has_permission(self, request: Request, view: Any) -> bool:
        return self._check(request, view)

    def has_object_permission(self, request: Request, view: Any, obj: Any) -> bool:
        return self._check(request, view, obj)


def requires_permission(permission: PermissionKey | str) -> type[BasePermission]:
    """Factory creating a DRF BasePermission subclass for a specific permission key."""

    class DynamicPermission(HasInstitutionPermission):
        required_permission = permission

    DynamicPermission.__name__ = f"Requires_{str(permission).replace('.', '_')}"
    return DynamicPermission


def requires_roles(*roles: str | UserRole) -> type[BasePermission]:
    """Factory creating a DRF BasePermission subclass requiring one of the specified roles."""
    normalized_roles = {r.value if hasattr(r, "value") else str(r) for r in roles}

    class RolePermission(BasePermission):
        def has_permission(self, request: Request, view: Any) -> bool:
            user = getattr(request, "user", None)
            tenant = getattr(request, "tenant", None)
            membership = get_active_membership(user, tenant)
            if not membership:
                return False
            return membership.role in normalized_roles

    RolePermission.__name__ = f"RequiresRoles_{'_'.join(sorted(normalized_roles))}"
    return RolePermission


class CanDecideStudentLeave(BasePermission):
    """Object-level permission for deciding student leave applications (D04 Section 6.1)."""

    def has_permission(self, request: Request, view: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        return has_institution_permission(request.user, PermissionKey.LEAVE_STUDENT_DECIDE, tenant)

    def has_object_permission(self, request: Request, view: Any, obj: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        return has_institution_permission(
            request.user, PermissionKey.LEAVE_STUDENT_DECIDE, tenant, obj=obj
        )


class CanDecideTeacherLeave(BasePermission):
    """Object-level permission for deciding teacher leave applications (D04 Section 6.2)."""

    def has_permission(self, request: Request, view: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        return has_institution_permission(request.user, PermissionKey.LEAVE_TEACHER_DECIDE, tenant)

    def has_object_permission(self, request: Request, view: Any, obj: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        return has_institution_permission(
            request.user, PermissionKey.LEAVE_TEACHER_DECIDE, tenant, obj=obj
        )


class CanPublishExamResult(BasePermission):
    """Object-level permission for publishing exam results (D04 Section 6.3)."""

    def has_permission(self, request: Request, view: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        return has_institution_permission(request.user, PermissionKey.RESULT_PUBLISH, tenant)

    def has_object_permission(self, request: Request, view: Any, obj: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        return has_institution_permission(
            request.user, PermissionKey.RESULT_PUBLISH, tenant, obj=obj
        )


class CanManageRestrictedDocument(BasePermission):
    """Permission class for restricted student documents (D04 Section 6.4)."""

    def has_permission(self, request: Request, view: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_VIEW, tenant
            )
        if request.method == "POST":
            return has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_UPLOAD, tenant
            )
        if request.method == "DELETE":
            return has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_DELETE, tenant
            )
        return False

    def has_object_permission(self, request: Request, view: Any, obj: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_VIEW, tenant, obj=obj
            )
        if request.method == "DELETE":
            return has_institution_permission(
                request.user, PermissionKey.STUDENT_DOCUMENT_DELETE, tenant, obj=obj
            )
        return False


class IsSelfOrPrivileged(BasePermission):
    """Allows user to access their own private record or grants access to privileged school staff."""

    def has_object_permission(self, request: Request, view: Any, obj: Any) -> bool:
        tenant = getattr(request, "tenant", None)
        membership = get_active_membership(request.user, tenant)
        if not membership:
            return False

        # Check if record belongs to actor
        target_id = getattr(obj, "student_id", None) or getattr(obj, "user_id", None)
        if target_id is not None and int(target_id) == int(request.user.id):
            return True

        # Privileged roles
        if membership.role in (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR):
            return True

        if membership.role == UserRole.TEACHER:
            return is_teacher_in_scope(request.user, obj)

        return False
