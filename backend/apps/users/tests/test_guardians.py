"""Test suite for Guardian contacts, shared-phone identity, and recipient resolution (M3.6, OCE-68).

Verifies:
- Contact Separation & No Login (AUTHZ-009, BR-005).
- Bangladesh Shared-Phone & Sibling Resolution.
- Multiple Guardians per Student & Primary Designation.
- Batch Recipient Resolution.
- Cross-Tenant Isolation & Rejection.
- REST API Endpoints & Role Authorization (Head Teacher, Staff, Teacher, Student).
- Structured Audit Logging.
"""

from unittest.mock import patch

import pytest
from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.audit.models import AuditEvent
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import (
    GuardianRelationship,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)
from apps.users.services import (
    add_institution_membership,
    create_guardian,
    delete_guardian,
    link_student_guardian,
    resolve_all_guardian_recipients_for_students,
    resolve_guardian_recipients,
    resolve_students_for_guardian_phone,
    unlink_student_guardian,
    update_guardian,
)
from apps.users.tokens import create_access_token


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def institution_a(db):
    return Institution.objects.create(
        name="Dhaka Model High School",
        code="dmhs-01",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def institution_b(db):
    return Institution.objects.create(
        name="Chittagong High School",
        code="chs-01",
        institution_type=InstitutionType.SCHOOL,
    )


@pytest.fixture
def head_teacher_a(db, institution_a):
    user = User.objects.create_user(
        phone_number="+8801711000010",
        pin="1357",
        name="Head Teacher",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_a,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def authorized_staff_a(db, institution_a):
    user = User.objects.create_user(
        phone_number="+8801711000011",
        pin="1357",
        name="Office Staff",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_a,
        role=UserRole.AUTHORIZED_STAFF,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def teacher_a(db, institution_a):
    user = User.objects.create_user(
        phone_number="+8801711000012",
        pin="1357",
        name="Class Teacher",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_a,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_one_a(db, institution_a):
    user = User.objects.create_user(
        phone_number="+8801711000013",
        pin="1357",
        name="Rahim Student",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_a,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_two_a(db, institution_a):
    user = User.objects.create_user(
        phone_number="+8801711000014",
        pin="1357",
        name="Karim Student",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_a,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def student_in_b(db, institution_b):
    user = User.objects.create_user(
        phone_number="+8801711000015",
        pin="1357",
        name="Chittagong Student",
        status=UserStatus.ACTIVE,
    )
    add_institution_membership(
        user=user,
        institution=institution_b,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.mark.django_db
class TestGuardianContactSeparation:
    """Verify contact separation & no login invariants (AUTHZ-009, BR-005)."""

    def test_guardian_has_no_credentials_or_login_ability(self, institution_a, api_client):
        """Guardians are contacts, not accounts; cannot login via auth endpoints."""
        guardian = create_guardian(
            institution=institution_a,
            name="Abdur Rahman (Father)",
            phone_number="01819000001",
            relationship_label="Father",
        )

        # Confirm normalized phone
        assert guardian.phone_number == "+8801819000001"
        assert not hasattr(guardian, "pin")
        assert not hasattr(guardian, "password")

        # No User record should exist for this phone
        assert not User.objects.filter(phone_number="+8801819000001").exists()

        # Login attempt with guardian's phone number fails with invalid credentials
        response = api_client.post(
            "/api/v1/auth/login/",
            {"phone_number": "01819000001", "pin": "1357"},
            format="json",
        )
        assert response.status_code in (status.HTTP_400_BAD_REQUEST, status.HTTP_401_UNAUTHORIZED)
        assert response.data["error"]["code"] == "INVALID_CREDENTIALS"

    def test_decoupled_if_teacher_is_also_a_guardian(self, institution_a, teacher_a):
        """If a teacher is also registered as a guardian for their child, records remain decoupled."""
        guardian_contact = create_guardian(
            institution=institution_a,
            name="Teacher As Parent",
            phone_number=teacher_a.phone_number,
            relationship_label="Mother",
        )

        assert guardian_contact.phone_number == teacher_a.phone_number
        assert guardian_contact.id != teacher_a.id
        # Modifying guardian does not touch user account
        update_guardian(guardian_contact, name="Updated Parent Name")
        teacher_a.refresh_from_db()
        assert teacher_a.name == "Class Teacher"


@pytest.mark.django_db
class TestSharedPhoneAndSiblings:
    """Verify shared-phone, household devices, and sibling resolution."""

    def test_siblings_in_same_school_sharing_guardian_phone(
        self, institution_a, student_one_a, student_two_a
    ):
        """Two siblings in the same school link to the same guardian contact phone."""
        shared_phone = "01711223344"
        guardian = create_guardian(
            institution=institution_a,
            name="Mr. Kamal Hossain",
            phone_number=shared_phone,
            relationship_label="Father",
        )

        link1 = link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=guardian,
            relationship=GuardianRelationship.FATHER,
            is_primary=True,
        )
        link2 = link_student_guardian(
            institution=institution_a,
            student=student_two_a,
            guardian=guardian,
            relationship=GuardianRelationship.FATHER,
            is_primary=True,
        )

        assert link1.guardian_id == guardian.id
        assert link2.guardian_id == guardian.id

        # Disambiguating lookup returns BOTH siblings for that phone
        resolved_students = resolve_students_for_guardian_phone(
            institution_id=institution_a.id,
            phone_number=shared_phone,
        )
        assert len(resolved_students) == 2
        student_names = {s["student_name"] for s in resolved_students}
        assert student_names == {"Rahim Student", "Karim Student"}

    def test_household_sharing_multiple_guardians_same_phone(self, institution_a, student_one_a):
        """Father and Mother sharing the same mobile handset."""
        shared_phone = "+8801911998877"
        father = create_guardian(
            institution=institution_a,
            name="Father Name",
            phone_number=shared_phone,
            relationship_label="Father",
        )
        mother = create_guardian(
            institution=institution_a,
            name="Mother Name",
            phone_number=shared_phone,
            relationship_label="Mother",
        )

        # Phone numbers are non-unique
        assert father.phone_number == mother.phone_number
        assert father.id != mother.id

        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=father,
            relationship=GuardianRelationship.FATHER,
            is_primary=True,
        )
        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=mother,
            relationship=GuardianRelationship.MOTHER,
            is_primary=False,
        )

        recipients = resolve_guardian_recipients(
            institution_id=institution_a.id,
            student_id=student_one_a.id,
            primary_only=False,
        )
        assert len(recipients) == 2

    def test_siblings_across_different_schools_no_cross_leak(
        self, institution_a, institution_b, student_one_a, student_in_b
    ):
        """Guardian has child in School A and child in School B. Strict tenant scoping prevents leakage."""
        phone = "01511002233"
        guardian_a = create_guardian(
            institution=institution_a,
            name="Parent in School A",
            phone_number=phone,
        )
        guardian_b = create_guardian(
            institution=institution_b,
            name="Parent in School B",
            phone_number=phone,
        )

        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=guardian_a,
        )
        link_student_guardian(
            institution=institution_b,
            student=student_in_b,
            guardian=guardian_b,
        )

        # Lookup in School A only returns School A student
        results_a = resolve_students_for_guardian_phone(
            institution_id=institution_a.id,
            phone_number=phone,
        )
        assert len(results_a) == 1
        assert results_a[0]["student_id"] == student_one_a.id

        # Lookup in School B only returns School B student
        results_b = resolve_students_for_guardian_phone(
            institution_id=institution_b.id,
            phone_number=phone,
        )
        assert len(results_b) == 1
        assert results_b[0]["student_id"] == student_in_b.id


@pytest.mark.django_db
class TestMultipleGuardiansAndPrimaryDesignation:
    """Verify primary contact toggling and notification filtering."""

    def test_primary_guardian_automatic_demotion(self, institution_a, student_one_a):
        """Marking a new primary contact demotes the previous primary contact for that student."""
        father = create_guardian(
            institution=institution_a,
            name="Father",
            phone_number="01711111111",
        )
        mother = create_guardian(
            institution=institution_a,
            name="Mother",
            phone_number="01722222222",
        )

        link1 = link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=father,
            relationship=GuardianRelationship.FATHER,
            is_primary=True,
        )
        assert link1.is_primary is True

        # Now link mother with is_primary=True
        link2 = link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=mother,
            relationship=GuardianRelationship.MOTHER,
            is_primary=True,
        )
        assert link2.is_primary is True

        link1.refresh_from_db()
        assert link1.is_primary is False

    def test_recipient_resolution_filters_and_fallback(self, institution_a, student_one_a):
        """Test primary_only filter, fallback, and SMS eligibility."""
        g1 = create_guardian(institution=institution_a, name="G1", phone_number="01711111111")
        g2 = create_guardian(institution=institution_a, name="G2", phone_number="01722222222")

        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=g1,
            is_primary=False,
            can_receive_sms=True,
        )
        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=g2,
            is_primary=False,
            can_receive_sms=False,  # Not SMS eligible
        )

        # All recipients
        all_recipients = resolve_guardian_recipients(
            institution_id=institution_a.id,
            student_id=student_one_a.id,
            only_sms_eligible=False,
        )
        assert len(all_recipients) == 2

        # SMS eligible only
        sms_recipients = resolve_guardian_recipients(
            institution_id=institution_a.id,
            student_id=student_one_a.id,
            only_sms_eligible=True,
        )
        assert len(sms_recipients) == 1
        assert sms_recipients[0].guardian_name == "G1"

        # Fallback when none marked primary
        primary_fallback = resolve_guardian_recipients(
            institution_id=institution_a.id,
            student_id=student_one_a.id,
            primary_only=True,
        )
        assert len(primary_fallback) == 1
        assert primary_fallback[0].guardian_name == "G1"

    def test_batch_resolution_for_multiple_students(
        self, institution_a, student_one_a, student_two_a
    ):
        """Batch recipient resolution resolves each student's contacts efficiently."""
        g1 = create_guardian(
            institution=institution_a, name="Father Rahim", phone_number="01711111111"
        )
        g2 = create_guardian(
            institution=institution_a, name="Father Karim", phone_number="01722222222"
        )

        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=g1,
            is_primary=True,
        )
        link_student_guardian(
            institution=institution_a,
            student=student_two_a,
            guardian=g2,
            is_primary=True,
        )

        batch_result = resolve_all_guardian_recipients_for_students(
            institution_id=institution_a.id,
            student_ids=[student_one_a.id, student_two_a.id],
            primary_only=True,
        )
        assert student_one_a.id in batch_result
        assert student_two_a.id in batch_result
        assert len(batch_result[student_one_a.id]) == 1
        assert batch_result[student_one_a.id][0].guardian_name == "Father Rahim"
        assert len(batch_result[student_two_a.id]) == 1
        assert batch_result[student_two_a.id][0].guardian_name == "Father Karim"


@pytest.mark.django_db
class TestTenantIsolationAndCrossTenantRejection:
    """Verify tenant isolation and cross-institution integrity."""

    def test_cross_tenant_student_guardian_link_rejected(
        self, institution_a, institution_b, student_one_a
    ):
        """Linking a student from School A to a guardian belonging to School B fails validation."""
        guardian_in_b = create_guardian(
            institution=institution_b,
            name="Guardian in B",
            phone_number="01888000000",
        )

        with pytest.raises(ValidationError):
            link_student_guardian(
                institution=institution_a,
                student=student_one_a,
                guardian=guardian_in_b,
            )

    def test_student_must_belong_to_institution(self, institution_a, student_in_b):
        """Attempting to link a student who does not belong to School A fails validation."""
        guardian_in_a = create_guardian(
            institution=institution_a,
            name="Guardian in A",
            phone_number="01888111111",
        )

        with pytest.raises(ValidationError):
            link_student_guardian(
                institution=institution_a,
                student=student_in_b,
                guardian=guardian_in_a,
            )


@pytest.mark.django_db
class TestGuardianApiEndpointsAndAuthorization:
    """Verify REST API permissions across roles."""

    def _auth_client(self, api_client, user, institution):
        token = create_access_token(user)
        api_client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {token}",
            HTTP_X_INSTITUTION_ID=str(institution.id),
        )

    def test_head_teacher_can_manage_guardians(
        self, api_client, institution_a, head_teacher_a, student_one_a
    ):
        """Head teacher has GUARDIAN_MANAGE and GUARDIAN_VIEW."""
        self._auth_client(api_client, head_teacher_a, institution_a)

        # 1. Create guardian
        post_resp = api_client.post(
            f"/api/v1/institutions/{institution_a.id}/guardians/",
            {
                "name": "Abdur Razzaq",
                "phone_number": "01712345678",
                "relationship_label": "Father",
                "email": "razzaq@example.com",
            },
            format="json",
        )
        assert post_resp.status_code == status.HTTP_201_CREATED
        guardian_id = post_resp.data["id"]

        # 2. List guardians
        list_resp = api_client.get(f"/api/v1/institutions/{institution_a.id}/guardians/")
        assert list_resp.status_code == status.HTTP_200_OK
        assert len(list_resp.data) == 1

        # 3. Link to student
        link_resp = api_client.post(
            f"/api/v1/institutions/{institution_a.id}/students/{student_one_a.id}/guardians/",
            {
                "guardian_id": guardian_id,
                "relationship": "FATHER",
                "is_primary": True,
            },
            format="json",
        )
        assert link_resp.status_code == status.HTTP_201_CREATED

        # 4. Update link
        patch_link = api_client.patch(
            f"/api/v1/institutions/{institution_a.id}/students/{student_one_a.id}/guardians/{guardian_id}/",
            {"relationship_label": "Abbu", "can_receive_sms": False},
            format="json",
        )
        assert patch_link.status_code == status.HTTP_200_OK
        assert patch_link.data["can_receive_sms"] is False

        # 5. Lookup by phone
        lookup_resp = api_client.get(
            f"/api/v1/institutions/{institution_a.id}/guardians/lookup/?phone=01712345678"
        )
        assert lookup_resp.status_code == status.HTTP_200_OK
        assert len(lookup_resp.data) == 1
        assert lookup_resp.data[0]["student_id"] == student_one_a.id

        # 6. Unlink
        unlink_resp = api_client.delete(
            f"/api/v1/institutions/{institution_a.id}/students/{student_one_a.id}/guardians/{guardian_id}/"
        )
        assert unlink_resp.status_code == status.HTTP_204_NO_CONTENT

        # 7. Delete guardian
        del_resp = api_client.delete(
            f"/api/v1/institutions/{institution_a.id}/guardians/{guardian_id}/"
        )
        assert del_resp.status_code == status.HTTP_204_NO_CONTENT

    def test_authorized_staff_can_manage_guardians(
        self, api_client, institution_a, authorized_staff_a, student_one_a
    ):
        """Authorized staff can also view and manage guardian records."""
        self._auth_client(api_client, authorized_staff_a, institution_a)

        post_resp = api_client.post(
            f"/api/v1/institutions/{institution_a.id}/guardians/",
            {"name": "Staff Added Guardian", "phone_number": "01755443322"},
            format="json",
        )
        assert post_resp.status_code == status.HTTP_201_CREATED

    def test_teacher_can_view_but_cannot_manage_guardians(
        self, api_client, institution_a, teacher_a, student_one_a
    ):
        """Teacher has GUARDIAN_VIEW but is denied GUARDIAN_MANAGE."""
        guardian = create_guardian(
            institution=institution_a,
            name="School Guardian",
            phone_number="01888776655",
        )
        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=guardian,
        )

        self._auth_client(api_client, teacher_a, institution_a)

        # GET is permitted
        get_resp = api_client.get(f"/api/v1/institutions/{institution_a.id}/guardians/")
        assert get_resp.status_code == status.HTTP_200_OK

        get_st_resp = api_client.get(
            f"/api/v1/institutions/{institution_a.id}/students/{student_one_a.id}/guardians/"
        )
        assert get_st_resp.status_code == status.HTTP_200_OK

        # POST create is denied
        post_resp = api_client.post(
            f"/api/v1/institutions/{institution_a.id}/guardians/",
            {"name": "Teacher Guardian", "phone_number": "01700000000"},
            format="json",
        )
        assert post_resp.status_code == status.HTTP_403_FORBIDDEN

        # POST link is denied
        link_resp = api_client.post(
            f"/api/v1/institutions/{institution_a.id}/students/{student_one_a.id}/guardians/",
            {"guardian_id": str(guardian.id)},
            format="json",
        )
        assert link_resp.status_code == status.HTTP_403_FORBIDDEN

    def test_student_can_view_own_guardians_only(
        self, api_client, institution_a, student_one_a, student_two_a
    ):
        """Student can view their own guardian contacts, but cannot view another student's."""
        g1 = create_guardian(
            institution=institution_a, name="Rahim Father", phone_number="01711111111"
        )
        g2 = create_guardian(
            institution=institution_a, name="Karim Father", phone_number="01722222222"
        )

        link_student_guardian(institution=institution_a, student=student_one_a, guardian=g1)
        link_student_guardian(institution=institution_a, student=student_two_a, guardian=g2)

        self._auth_client(api_client, student_one_a, institution_a)

        # View own contacts
        own_resp = api_client.get(
            f"/api/v1/institutions/{institution_a.id}/students/{student_one_a.id}/guardians/"
        )
        assert own_resp.status_code == status.HTTP_200_OK
        assert len(own_resp.data) == 1
        assert own_resp.data[0]["guardian_name"] == "Rahim Father"

        # Attempt to view another student's contacts -> 403 Forbidden
        other_resp = api_client.get(
            f"/api/v1/institutions/{institution_a.id}/students/{student_two_a.id}/guardians/"
        )
        assert other_resp.status_code == status.HTTP_403_FORBIDDEN

        # Attempt to create guardian -> 403 Forbidden
        post_resp = api_client.post(
            f"/api/v1/institutions/{institution_a.id}/guardians/",
            {"name": "Self Added Guardian", "phone_number": "01733333333"},
            format="json",
        )
        assert post_resp.status_code == status.HTTP_403_FORBIDDEN

    def test_unauthenticated_requests_denied(self, api_client, institution_a):
        """Unauthenticated requests are rejected with 401 Unauthorized."""
        resp = api_client.get(f"/api/v1/institutions/{institution_a.id}/guardians/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.django_db
class TestGuardianAuditLogging:
    """Verify structured audit logging for guardian lifecycle and linking."""

    @patch("apps.users.events.logger.info")
    def test_audit_logs_emitted_for_lifecycle(
        self, mock_info, institution_a, head_teacher_a, student_one_a
    ):
        """Lifecycle operations emit structured events."""
        # Create
        guardian = create_guardian(
            institution=institution_a,
            name="Audited Guardian",
            phone_number="01799887766",
            actor=head_teacher_a,
        )
        assert any("Guardian created" in str(call) for call in mock_info.call_args_list)
        assert AuditEvent.all_objects.filter(action_code="guardian.created").exists()

        # Update
        update_guardian(guardian, actor=head_teacher_a, name="Audited Guardian Updated")
        assert any("Guardian updated" in str(call) for call in mock_info.call_args_list)
        assert AuditEvent.all_objects.filter(action_code="guardian.updated").exists()

        # Link
        link_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=guardian,
            actor=head_teacher_a,
        )
        assert any("Student guardian linked" in str(call) for call in mock_info.call_args_list)
        assert AuditEvent.all_objects.filter(action_code="student_guardian.linked").exists()

        # Unlink
        unlink_student_guardian(
            institution=institution_a,
            student=student_one_a,
            guardian=guardian,
            actor=head_teacher_a,
        )
        assert any("Student guardian unlinked" in str(call) for call in mock_info.call_args_list)
        assert AuditEvent.all_objects.filter(action_code="student_guardian.unlinked").exists()

        # Delete
        delete_guardian(guardian, actor=head_teacher_a)
        assert any("Guardian deleted" in str(call) for call in mock_info.call_args_list)
        assert AuditEvent.all_objects.filter(action_code="guardian.deleted").exists()
