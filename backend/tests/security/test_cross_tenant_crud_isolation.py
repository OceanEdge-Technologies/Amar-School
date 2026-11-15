"""Automated security tests for cross-tenant CRUD isolation (M3.8, OCE-70).

Verifies PRD TEN-004 to TEN-008, AUTHZ-002, and D06 tenant-safety rules:
- Cross-tenant List, Detail, Create, Update, Delete rejection.
- Server-side tenant context resolution (preventing header/payload spoofing).
- Foreign key cross-tenant referential integrity.
- Deny-by-default behavior when no tenant context is active.
"""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.institutions.context import clear_current_tenant, tenant_context
from apps.users.models import (
    Guardian,
    InstitutionMembership,
    MembershipStatus,
    StudentGuardian,
    UserRole,
)


@pytest.mark.django_db
class TestCrossTenantListIsolation:
    def test_list_guardians_strictly_scoped_to_active_institution(self, multi_tenant_env):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # School A head teacher lists guardians
        response = client_a.get(f"/api/v1/institutions/{env.school_a.id}/guardians/")
        assert response.status_code == status.HTTP_200_OK

        returned_ids = [g["id"] for g in response.data]
        assert str(env.guardian_a1.id) in returned_ids
        assert str(env.guardian_a2.id) in returned_ids
        # School B's guardian must never appear in School A's response
        assert str(env.guardian_b1.id) not in returned_ids

    def test_list_guardians_in_other_institution_returns_403_forbidden(self, multi_tenant_env):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # School A head teacher attempts to list School B's guardians
        response = client_a.get(f"/api/v1/institutions/{env.school_b.id}/guardians/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_list_student_guardians_in_other_institution_returns_403_forbidden(
        self, multi_tenant_env
    ):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # School A head teacher attempts to list School B's student links
        url = f"/api/v1/institutions/{env.school_b.id}/students/{env.student_b.id}/guardians/"
        response = client_a.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_list_audit_logs_in_other_institution_returns_403_forbidden(self, multi_tenant_env):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # School A head teacher attempts to read School B's audit logs
        response = client_a.get(f"/api/v1/institutions/{env.school_b.id}/audit-logs/")
        assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestCrossTenantDetailIsolation:
    def test_detail_guardian_from_other_institution_via_own_url_returns_404(self, multi_tenant_env):
        """A UUID from another institution must not reveal record existence (D08 Section 4)."""
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # Requesting School B's guardian ID under School A's endpoint returns 404
        url = f"/api/v1/institutions/{env.school_a.id}/guardians/{env.guardian_b1.id}/"
        response = client_a.get(url)
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_detail_guardian_from_other_institution_via_other_url_returns_403(
        self, multi_tenant_env
    ):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # Requesting School B's guardian ID under School B's endpoint returns 403
        url = f"/api/v1/institutions/{env.school_b.id}/guardians/{env.guardian_b1.id}/"
        response = client_a.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_detail_student_guardian_from_other_institution_returns_404(self, multi_tenant_env):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        url = f"/api/v1/institutions/{env.school_a.id}/students/{env.student_a1.id}/guardians/{env.student_guardian_b1.id}/"
        response = client_a.get(url)
        assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
class TestCrossTenantCreateIsolation:
    def test_create_guardian_payload_institution_id_override_is_ignored(self, multi_tenant_env):
        """Server-side context overrides any client-submitted institution_id (AUTHZ-002, D08 Section 6)."""
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # Client submits payload attempting to inject School B's institution_id
        payload = {
            "name": "Tampered Institution Guardian",
            "phone_number": "+8801711999111",
            "relationship_label": "Guardian",
            "institution_id": env.school_b.id,
        }
        url = f"/api/v1/institutions/{env.school_a.id}/guardians/"
        response = client_a.post(url, data=payload, format="json")
        assert response.status_code == status.HTTP_201_CREATED

        # Created record must strictly belong to School A, not School B
        created_id = response.data["id"]
        guardian = Guardian.all_objects.get(id=created_id)
        assert guardian.institution_id == env.school_a.id
        assert guardian.institution_id != env.school_b.id

    def test_create_guardian_in_other_institution_url_returns_403(self, multi_tenant_env):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        payload = {
            "name": "Unauthorized Cross-Tenant Create",
            "phone_number": "+8801711999222",
            "relationship_label": "Guardian",
        }
        url = f"/api/v1/institutions/{env.school_b.id}/guardians/"
        response = client_a.post(url, data=payload, format="json")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_linking_student_to_cross_institution_guardian_fails(self, multi_tenant_env):
        """Cross-tenant foreign key linkage must be rejected server-side (D06 Section 14)."""
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # Attempt to link School A's student to School B's guardian
        payload = {
            "guardian_id": str(env.guardian_b1.id),
            "relationship": "Uncle",
            "is_primary": False,
            "can_receive_sms": True,
        }
        url = f"/api/v1/institutions/{env.school_a.id}/students/{env.student_a1.id}/guardians/"
        response = client_a.post(url, data=payload, format="json")
        # Guardian must not be found within School A tenant context
        assert response.status_code in (status.HTTP_400_BAD_REQUEST, status.HTTP_404_NOT_FOUND)


@pytest.mark.django_db
class TestCrossTenantUpdateAndDeleteIsolation:
    def test_update_guardian_in_other_institution_returns_404(self, multi_tenant_env):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        url = f"/api/v1/institutions/{env.school_a.id}/guardians/{env.guardian_b1.id}/"
        response = client_a.patch(url, data={"name": "Hacked Name"}, format="json")
        assert response.status_code == status.HTTP_404_NOT_FOUND

        # Ensure no change occurred in DB
        env.guardian_b1.refresh_from_db()
        assert env.guardian_b1.name != "Hacked Name"

    def test_delete_guardian_in_other_institution_returns_404(self, multi_tenant_env):
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        url = f"/api/v1/institutions/{env.school_a.id}/guardians/{env.guardian_b1.id}/"
        response = client_a.delete(url)
        assert response.status_code == status.HTTP_404_NOT_FOUND

        # Verify record still exists in School B
        assert Guardian.all_objects.filter(id=env.guardian_b1.id).exists()

    def test_cross_tenant_membership_approval_denied(self, multi_tenant_env):
        """Head Teacher of School A cannot approve or reject memberships in School B."""
        env = multi_tenant_env
        client_a = env.client_for(env.head_teacher_a, env.school_a)

        # Create a pending membership in School B
        with tenant_context(env.school_b.id):
            pending_mem_b = InstitutionMembership.objects.create(
                institution=env.school_b,
                user=env.pending_member_user,
                role=UserRole.TEACHER,
                status=MembershipStatus.PENDING,
            )

        # Head Teacher of School A attempts to approve School B's membership via School A's endpoint
        url_a = f"/api/v1/institutions/{env.school_a.id}/memberships/{pending_mem_b.id}/approve/"
        res_a = client_a.post(url_a)
        assert res_a.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

        # Head Teacher of School A attempts to approve via School B's endpoint
        url_b = f"/api/v1/institutions/{env.school_b.id}/memberships/{pending_mem_b.id}/approve/"
        res_b = client_a.post(url_b)
        assert res_b.status_code in (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND)

        # Status must remain PENDING
        pending_mem_b.refresh_from_db()
        assert pending_mem_b.status == MembershipStatus.PENDING


@pytest.mark.django_db
class TestTenantContextAndHeaderSpoofing:
    def test_header_spoofing_other_tenant_id_is_rejected(self, multi_tenant_env):
        """Client sending X-Tenant-ID for an institution they do not belong to is rejected."""
        env = multi_tenant_env
        client = env.client_for(
            env.teacher_a1, env.school_b
        )  # Teacher in A sending B's tenant header

        # Request to me/memberships or tenant-checked endpoint
        response = client.get(f"/api/v1/institutions/{env.school_b.id}/guardians/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_multi_tenant_user_switches_context_correctly(self, multi_tenant_env):
        """User belonging to both School A and Coaching C has role evaluated per tenant (PERM-T016)."""
        env = multi_tenant_env

        # multi_tenant_user is TEACHER in School A, STUDENT in Coaching C
        client_in_a = env.client_for(env.multi_tenant_user, env.school_a)
        res_a = client_in_a.get(f"/api/v1/institutions/{env.school_a.id}/guardians/")
        # Teachers have GUARDIAN_VIEW -> 200 OK
        assert res_a.status_code == status.HTTP_200_OK

        client_in_c = env.client_for(env.multi_tenant_user, env.coaching_c)
        res_c = client_in_c.get(f"/api/v1/institutions/{env.coaching_c.id}/guardians/")
        # Students do NOT have institution-wide GUARDIAN_VIEW -> 403 Forbidden
        assert res_c.status_code == status.HTTP_403_FORBIDDEN

    def test_orm_deny_by_default_without_tenant_context(self, multi_tenant_env):
        """Deny-by-default: Unscoped default manager queries return empty querysets."""
        clear_current_tenant()

        assert Guardian.objects.count() == 0
        assert StudentGuardian.objects.count() == 0
        assert InstitutionMembership.objects.count() == 0

        # all_objects explicit manager still accesses records for system/admin tasks
        assert Guardian.all_objects.count() >= 3
        assert StudentGuardian.all_objects.count() >= 2
        assert InstitutionMembership.all_objects.count() >= 10
