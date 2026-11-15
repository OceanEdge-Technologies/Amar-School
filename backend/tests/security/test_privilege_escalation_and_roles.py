"""Automated security tests for privilege escalation prevention and role boundaries (M3.8, OCE-70).

Verifies D04 (Roles and Permissions Matrix v1.0), AUTHZ-001 through AUTHZ-008,
and test cases PERM-T001 through PERM-T020:
- Horizontal and vertical privilege escalation rejection.
- Object-level authorization policy invariants (leave, documents, results).
- Inactive, suspended, and pending membership access denial.
- Incompatible institution-role assignment rejection.
"""

from __future__ import annotations

import uuid

import pytest
from rest_framework import status

from apps.users.models import InstitutionMembership, UserRole
from apps.users.permissions import (
    ALLOWED_INSTITUTION_ROLES,
    PermissionKey,
    has_institution_permission,
)


@pytest.mark.django_db
class TestStudentPrivilegeEscalation:
    def test_student_cannot_list_institution_guardians(self, multi_tenant_env):
        env = multi_tenant_env
        client = env.client_for(env.student_a1, env.school_a)

        response = client.get(f"/api/v1/institutions/{env.school_a.id}/guardians/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_student_cannot_create_or_manage_guardians(self, multi_tenant_env):
        env = multi_tenant_env
        client = env.client_for(env.student_a1, env.school_a)

        # Create guardian
        res_create = client.post(
            f"/api/v1/institutions/{env.school_a.id}/guardians/",
            data={"name": "Hacked", "phone_number": "+8801711999999"},
        )
        assert res_create.status_code == status.HTTP_403_FORBIDDEN

        # Delete guardian
        res_del = client.delete(
            f"/api/v1/institutions/{env.school_a.id}/guardians/{env.guardian_a1.id}/"
        )
        assert res_del.status_code == status.HTTP_403_FORBIDDEN

    def test_student_cannot_view_other_students_guardians(self, multi_tenant_env):
        env = multi_tenant_env
        client = env.client_for(env.student_a1, env.school_a)

        # Student A1 attempts to view Student A2's guardian contacts
        url = f"/api/v1/institutions/{env.school_a.id}/students/{env.student_a2.id}/guardians/"
        response = client.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_student_cannot_view_audit_logs(self, multi_tenant_env):
        env = multi_tenant_env
        client = env.client_for(env.student_a1, env.school_a)

        url = f"/api/v1/institutions/{env.school_a.id}/audit-logs/"
        response = client.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestTeacherPrivilegeEscalation:
    def test_teacher_cannot_manage_guardians(self, multi_tenant_env):
        """Teachers have GUARDIAN_VIEW but strictly NO GUARDIAN_MANAGE (D04 Section 5)."""
        env = multi_tenant_env
        client = env.client_for(env.teacher_a1, env.school_a)

        # Teacher lists -> 200 OK
        res_list = client.get(f"/api/v1/institutions/{env.school_a.id}/guardians/")
        assert res_list.status_code == status.HTTP_200_OK

        # Teacher attempts create -> 403 Forbidden
        res_create = client.post(
            f"/api/v1/institutions/{env.school_a.id}/guardians/",
            data={"name": "Teacher Guardian", "phone_number": "+8801711888111"},
        )
        assert res_create.status_code == status.HTTP_403_FORBIDDEN

        # Teacher attempts delete -> 403 Forbidden
        res_del = client.delete(
            f"/api/v1/institutions/{env.school_a.id}/guardians/{env.guardian_a1.id}/"
        )
        assert res_del.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_cannot_approve_memberships(self, multi_tenant_env):
        env = multi_tenant_env
        client = env.client_for(env.teacher_a1, env.school_a)

        target_membership = InstitutionMembership.all_objects.filter(
            user=env.pending_member_user
        ).first()
        url = f"/api/v1/institutions/{env.school_a.id}/memberships/{target_membership.id}/approve/"
        response = client.post(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_cannot_view_audit_logs(self, multi_tenant_env):
        env = multi_tenant_env
        client = env.client_for(env.teacher_a1, env.school_a)

        url = f"/api/v1/institutions/{env.school_a.id}/audit-logs/"
        response = client.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_cannot_approve_own_leave(self, multi_tenant_env):
        """Teacher approving own leave is strictly denied (PERM-T008)."""
        env = multi_tenant_env
        teacher = env.teacher_a1

        class DummyLeaveApplication:
            institution_id = env.school_a.id
            teacher_id = teacher.id

        allowed = has_institution_permission(
            teacher,
            PermissionKey.LEAVE_TEACHER_DECIDE,
            institution=env.school_a,
            obj=DummyLeaveApplication(),
        )
        assert allowed is False

    def test_teacher_cannot_delete_restricted_documents(self, multi_tenant_env):
        """Teacher deleting student document is strictly prohibited (PERM-T013)."""
        env = multi_tenant_env
        teacher = env.teacher_a1

        class DummyDocument:
            institution_id = env.school_a.id
            id = uuid.uuid4()

        allowed = has_institution_permission(
            teacher,
            PermissionKey.STUDENT_DOCUMENT_DELETE,
            institution=env.school_a,
            obj=DummyDocument(),
        )
        assert allowed is False


@pytest.mark.django_db
class TestAuthorizedStaffPrivilegeBoundaries:
    def test_staff_cannot_delete_restricted_documents(self, multi_tenant_env):
        """Authorized Staff viewing/uploading is allowed, but delete is NO (PERM-T012)."""
        env = multi_tenant_env
        staff = env.staff_a

        class DummyDocument:
            institution_id = env.school_a.id
            id = uuid.uuid4()

        # View allowed
        can_view = has_institution_permission(
            staff,
            PermissionKey.STUDENT_DOCUMENT_VIEW,
            institution=env.school_a,
            obj=DummyDocument(),
        )
        assert can_view is True

        # Upload allowed
        can_upload = has_institution_permission(
            staff,
            PermissionKey.STUDENT_DOCUMENT_UPLOAD,
            institution=env.school_a,
            obj=DummyDocument(),
        )
        assert can_upload is True

        # Delete strictly denied (PERM-T012)
        can_delete = has_institution_permission(
            staff,
            PermissionKey.STUDENT_DOCUMENT_DELETE,
            institution=env.school_a,
            obj=DummyDocument(),
        )
        assert can_delete is False

    def test_staff_cannot_override_student_leave(self, multi_tenant_env):
        env = multi_tenant_env
        staff = env.staff_a

        class DummyLeave:
            institution_id = env.school_a.id
            id = uuid.uuid4()

        allowed = has_institution_permission(
            staff,
            PermissionKey.LEAVE_STUDENT_DECIDE,
            institution=env.school_a,
            obj=DummyLeave(),
        )
        assert allowed is False


@pytest.mark.django_db
class TestAccountStatusAndMembershipStateEnforcement:
    def test_suspended_user_is_denied_api_access(self, multi_tenant_env):
        """Suspended user cannot perform API operations (AUTHZ-004, PERM-T017)."""
        env = multi_tenant_env
        client = env.client_for(env.suspended_user, env.school_a)

        response = client.get(f"/api/v1/institutions/{env.school_a.id}/guardians/")
        assert response.status_code in (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)

    def test_pending_membership_is_denied_api_access(self, multi_tenant_env):
        """User with PENDING membership cannot access institution resources (DEC-07)."""
        env = multi_tenant_env
        client = env.client_for(env.pending_member_user, env.school_a)

        response = client.get(f"/api/v1/institutions/{env.school_a.id}/guardians/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_suspended_membership_is_denied_api_access(self, multi_tenant_env):
        """User with SUSPENDED membership cannot access institution resources."""
        env = multi_tenant_env
        client = env.client_for(env.suspended_member_user, env.school_a)

        response = client.get(f"/api/v1/institutions/{env.school_a.id}/guardians/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_unauthenticated_requests_are_denied_401(self, multi_tenant_env):
        """Anonymous access to protected endpoints returns 401 Unauthorized."""
        env = multi_tenant_env
        anon_client = env.client_for(None)

        endpoints = [
            f"/api/v1/institutions/{env.school_a.id}/guardians/",
            f"/api/v1/institutions/{env.school_a.id}/students/{env.student_a1.id}/guardians/",
            f"/api/v1/institutions/{env.school_a.id}/audit-logs/",
            "/api/v1/auth/me/",
            "/api/v1/auth/me/permissions/",
        ]
        for url in endpoints:
            res = anon_client.get(url)
            assert res.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.django_db
class TestInstitutionRoleCompatibility:
    def test_role_must_match_institution_type_matrix(self, multi_tenant_env):
        """D04 Section 7.1 & 7.2 institution-role constraints (PERM-T020)."""
        env = multi_tenant_env

        # School valid roles: STUDENT, TEACHER, HEAD_TEACHER, AUTHORIZED_STAFF
        school_roles = ALLOWED_INSTITUTION_ROLES[env.school_a.institution_type]
        assert UserRole.HEAD_TEACHER in school_roles
        assert UserRole.AUTHORIZED_STAFF in school_roles
        assert UserRole.COACHING_DIRECTOR not in school_roles

        # Coaching valid roles: STUDENT, TEACHER, COACHING_DIRECTOR
        coaching_roles = ALLOWED_INSTITUTION_ROLES[env.coaching_c.institution_type]
        assert UserRole.COACHING_DIRECTOR in coaching_roles
        assert UserRole.HEAD_TEACHER not in coaching_roles
        assert UserRole.AUTHORIZED_STAFF not in coaching_roles
