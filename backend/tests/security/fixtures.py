"""Reusable multi-tenant fixtures and test factory primitives (M3.8, OCE-70).

Provides standardized, isolated multi-institution test environments across
Schools, Coaching Centers, and administrative/academic roles.
"""

from __future__ import annotations

from dataclasses import dataclass

import pytest
from rest_framework.test import APIClient

from apps.common.audit.models import AuditEvent, AuditSource
from apps.institutions.context import clear_current_tenant, tenant_context
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import (
    Guardian,
    InstitutionMembership,
    MembershipStatus,
    StudentGuardian,
    User,
    UserRole,
    UserStatus,
)
from apps.users.tokens import create_access_token


@dataclass
class MultiTenantEnvironment:
    """Encapsulates a fully initialized multi-tenant test topography."""

    # Institutions
    school_a: Institution
    school_b: Institution
    coaching_c: Institution

    # Users in School A
    head_teacher_a: User
    teacher_a1: User
    teacher_a2: User
    staff_a: User
    student_a1: User
    student_a2: User
    guardian_user_a: User  # A user who is also a parent in School A

    # Users in School B
    head_teacher_b: User
    teacher_b: User
    staff_b: User
    student_b: User

    # Users in Coaching Center C
    coaching_director: User
    teacher_c: User
    student_c: User

    # Edge-case users
    suspended_user: User
    pending_member_user: User
    suspended_member_user: User
    multi_tenant_user: User  # Member in both School A and Coaching C

    # Contacts & Relationships
    guardian_a1: Guardian
    guardian_a2: Guardian
    guardian_b1: Guardian
    student_guardian_a1: StudentGuardian
    student_guardian_b1: StudentGuardian

    # Audit Events
    audit_event_a: AuditEvent
    audit_event_b: AuditEvent
    platform_audit_event: AuditEvent

    def client_for(self, user: User | None, tenant: Institution | None = None) -> APIClient:
        """Create an authenticated APIClient with tenant header where applicable."""
        client = APIClient()
        if user is not None:
            token = create_access_token(user)
            client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        if tenant is not None:
            client.defaults["HTTP_X_TENANT_ID"] = str(tenant.id)
        return client


@pytest.fixture
def multi_tenant_env() -> MultiTenantEnvironment:
    """Fixture initializing a rich 3-tenant environment with users, roles, and contacts."""
    clear_current_tenant()

    # 1. Institutions
    school_a = Institution.objects.create(
        name="Dhanmondi Govt High School",
        code="dhs-sec",
        institution_type=InstitutionType.SCHOOL,
    )
    school_b = Institution.objects.create(
        name="Chittagong Collegiate School",
        code="ccs-sec",
        institution_type=InstitutionType.SCHOOL,
    )
    coaching_c = Institution.objects.create(
        name="Apex Science Coaching",
        code="asc-sec",
        institution_type=InstitutionType.COACHING_CENTER,
    )

    # 2. Users in School A
    ht_a = User.objects.create_user(
        phone_number="01711100001", pin="5829", name="Head Teacher Alpha"
    )
    t_a1 = User.objects.create_user(
        phone_number="01711100002", pin="5829", name="Teacher Alpha One"
    )
    t_a2 = User.objects.create_user(
        phone_number="01711100003", pin="5829", name="Teacher Alpha Two"
    )
    staff_a = User.objects.create_user(phone_number="01711100004", pin="5829", name="Staff Alpha")
    st_a1 = User.objects.create_user(
        phone_number="01711100005", pin="5829", name="Student Alpha One"
    )
    st_a2 = User.objects.create_user(
        phone_number="01711100006", pin="5829", name="Student Alpha Two"
    )
    guard_user_a = User.objects.create_user(
        phone_number="01711100007", pin="5829", name="Parent User Alpha"
    )

    # 3. Users in School B
    ht_b = User.objects.create_user(
        phone_number="01711200001", pin="5829", name="Head Teacher Beta"
    )
    t_b = User.objects.create_user(phone_number="01711200002", pin="5829", name="Teacher Beta")
    staff_b = User.objects.create_user(phone_number="01711200003", pin="5829", name="Staff Beta")
    st_b = User.objects.create_user(phone_number="01711200004", pin="5829", name="Student Beta")

    # 4. Users in Coaching C
    cd_c = User.objects.create_user(
        phone_number="01711300001", pin="5829", name="Coaching Director Gamma"
    )
    t_c = User.objects.create_user(phone_number="01711300002", pin="5829", name="Teacher Gamma")
    st_c = User.objects.create_user(phone_number="01711300003", pin="5829", name="Student Gamma")

    # 5. Edge-case Users
    susp_user = User.objects.create_user(
        phone_number="01711400001", pin="5829", name="Suspended User", status=UserStatus.SUSPENDED
    )
    pending_user = User.objects.create_user(
        phone_number="01711400002", pin="5829", name="Pending Member"
    )
    susp_member_user = User.objects.create_user(
        phone_number="01711400003", pin="5829", name="Suspended Member"
    )
    multi_user = User.objects.create_user(
        phone_number="01711400004", pin="5829", name="Multi Tenant User"
    )

    # 6. Memberships
    with tenant_context(school_a.id):
        InstitutionMembership.objects.create(
            institution=school_a, user=ht_a, role=UserRole.HEAD_TEACHER
        )
        InstitutionMembership.objects.create(institution=school_a, user=t_a1, role=UserRole.TEACHER)
        InstitutionMembership.objects.create(institution=school_a, user=t_a2, role=UserRole.TEACHER)
        InstitutionMembership.objects.create(
            institution=school_a, user=staff_a, role=UserRole.AUTHORIZED_STAFF
        )
        InstitutionMembership.objects.create(
            institution=school_a, user=st_a1, role=UserRole.STUDENT
        )
        InstitutionMembership.objects.create(
            institution=school_a, user=st_a2, role=UserRole.STUDENT
        )
        InstitutionMembership.objects.create(
            institution=school_a, user=susp_user, role=UserRole.TEACHER
        )
        InstitutionMembership.objects.create(
            institution=school_a,
            user=pending_user,
            role=UserRole.TEACHER,
            status=MembershipStatus.PENDING,
        )
        InstitutionMembership.objects.create(
            institution=school_a,
            user=susp_member_user,
            role=UserRole.TEACHER,
            status=MembershipStatus.SUSPENDED,
        )
        InstitutionMembership.objects.create(
            institution=school_a, user=multi_user, role=UserRole.TEACHER
        )

    with tenant_context(school_b.id):
        InstitutionMembership.objects.create(
            institution=school_b, user=ht_b, role=UserRole.HEAD_TEACHER
        )
        InstitutionMembership.objects.create(institution=school_b, user=t_b, role=UserRole.TEACHER)
        InstitutionMembership.objects.create(
            institution=school_b, user=staff_b, role=UserRole.AUTHORIZED_STAFF
        )
        InstitutionMembership.objects.create(institution=school_b, user=st_b, role=UserRole.STUDENT)

    with tenant_context(coaching_c.id):
        InstitutionMembership.objects.create(
            institution=coaching_c, user=cd_c, role=UserRole.COACHING_DIRECTOR
        )
        InstitutionMembership.objects.create(
            institution=coaching_c, user=t_c, role=UserRole.TEACHER
        )
        InstitutionMembership.objects.create(
            institution=coaching_c, user=st_c, role=UserRole.STUDENT
        )
        InstitutionMembership.objects.create(
            institution=coaching_c, user=multi_user, role=UserRole.STUDENT
        )

    # 7. Guardian Contacts and Links
    with tenant_context(school_a.id):
        g_a1 = Guardian.objects.create(
            institution=school_a,
            name="Mr. Kamal Hossain",
            phone_number="+8801711500001",
            relationship_label="Father",
        )
        g_a2 = Guardian.objects.create(
            institution=school_a,
            name="Mrs. Nasrin Akter",
            phone_number="+8801711500002",
            relationship_label="Mother",
        )
        sg_a1 = StudentGuardian.objects.create(
            institution=school_a,
            student_id=st_a1.id,
            guardian=g_a1,
            relationship="Father",
            is_primary=True,
            can_receive_sms=True,
        )

    with tenant_context(school_b.id):
        g_b1 = Guardian.objects.create(
            institution=school_b,
            name="Mr. Rafiqul Islam",
            phone_number="+8801711500003",
            relationship_label="Father",
        )
        sg_b1 = StudentGuardian.objects.create(
            institution=school_b,
            student_id=st_b.id,
            guardian=g_b1,
            relationship="Father",
            is_primary=True,
            can_receive_sms=True,
        )

    # 8. Audit Events
    audit_a = AuditEvent.all_objects.create(
        institution=school_a,
        action_code="school.setup_completed",
        entity_type="institution",
        entity_id=str(school_a.id),
        actor_user=ht_a,
        actor_label=ht_a.name,
        source=AuditSource.API,
    )
    audit_b = AuditEvent.all_objects.create(
        institution=school_b,
        action_code="school.setup_completed",
        entity_type="institution",
        entity_id=str(school_b.id),
        actor_user=ht_b,
        actor_label=ht_b.name,
        source=AuditSource.API,
    )
    audit_platform = AuditEvent.all_objects.create(
        institution=None,
        action_code="platform.maintenance_scheduled",
        entity_type="system",
        entity_id="0",
        actor_label="platform_admin",
        source=AuditSource.SYSTEM,
    )

    clear_current_tenant()

    return MultiTenantEnvironment(
        school_a=school_a,
        school_b=school_b,
        coaching_c=coaching_c,
        head_teacher_a=ht_a,
        teacher_a1=t_a1,
        teacher_a2=t_a2,
        staff_a=staff_a,
        student_a1=st_a1,
        student_a2=st_a2,
        guardian_user_a=guard_user_a,
        head_teacher_b=ht_b,
        teacher_b=t_b,
        staff_b=staff_b,
        student_b=st_b,
        coaching_director=cd_c,
        teacher_c=t_c,
        student_c=st_c,
        suspended_user=susp_user,
        pending_member_user=pending_user,
        suspended_member_user=susp_member_user,
        multi_tenant_user=multi_user,
        guardian_a1=g_a1,
        guardian_a2=g_a2,
        guardian_b1=g_b1,
        student_guardian_a1=sg_a1,
        student_guardian_b1=sg_b1,
        audit_event_a=audit_a,
        audit_event_b=audit_b,
        platform_audit_event=audit_platform,
    )
