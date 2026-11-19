"""Security tests for institution membership APIs (membership security fix)."""

import pytest
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionType
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token


@pytest.fixture
def school(db):
    return Institution.objects.create(
        name="Security School", code="sec-school", institution_type=InstitutionType.SCHOOL
    )


@pytest.fixture
def coaching(db):
    return Institution.objects.create(
        name="Security Coaching",
        code="sec-coaching",
        institution_type=InstitutionType.COACHING_CENTER,
    )


def _user(phone: str, name: str) -> User:
    return User.objects.create_user(
        phone_number=phone, pin="1357", name=name, status=UserStatus.ACTIVE
    )


@pytest.fixture
def head(school):
    user = _user("+8801811200001", "Head Teacher")
    add_institution_membership(
        user=user,
        institution=school,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def staff(school):
    user = _user("+8801811200002", "Authorized Staff")
    add_institution_membership(
        user=user,
        institution=school,
        role=UserRole.AUTHORIZED_STAFF,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def teacher(school):
    user = _user("+8801811200003", "Teacher")
    add_institution_membership(
        user=user,
        institution=school,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def student(school):
    user = _user("+8801811200004", "Student")
    add_institution_membership(
        user=user,
        institution=school,
        role=UserRole.STUDENT,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def director_coaching(coaching):
    user = _user("+8801811200005", "Coaching Director")
    add_institution_membership(
        user=user,
        institution=coaching,
        role=UserRole.COACHING_DIRECTOR,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def target_user():
    return _user("+8801811200006", "Target User")


@pytest.fixture
def coaching_membership(coaching, target_user):
    return add_institution_membership(
        user=target_user,
        institution=coaching,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
    )


def client_for(user, institution):
    client = APIClient()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {create_access_token(user)}",
        HTTP_X_INSTITUTION_ID=str(institution.id),
    )
    return client


def membership_url(institution, membership_id=None):
    base = f"/api/v1/institutions/{institution.id}/memberships/"
    return base if membership_id is None else f"{base}{membership_id}/"


@pytest.mark.django_db
class TestMembershipApiAuthentication:
    def test_unauthenticated_requests_are_rejected(self, school, target_user):
        client = APIClient()
        assert client.get(membership_url(school)).status_code in (401, 403)

        create = client.post(
            membership_url(school),
            {"user_id": target_user.id, "role": "TEACHER", "status": "ACTIVE"},
            format="json",
        )
        assert create.status_code in (401, 403)

        pending = add_institution_membership(
            user=target_user,
            institution=school,
            role=UserRole.TEACHER,
            status=MembershipStatus.PENDING,
        )
        assert client.get(membership_url(school, pending.id)).status_code in (401, 403)
        assert client.patch(
            membership_url(school, pending.id), {"status": "ACTIVE"}, format="json"
        ).status_code in (401, 403)
        assert client.post(membership_url(school, pending.id) + "approve/").status_code in (
            401,
            403,
        )
        assert client.post(
            membership_url(school, pending.id) + "reject/",
            {"reason": "no"},
            format="json",
        ).status_code in (401, 403)

    def test_teacher_and_student_cannot_list_or_create(self, school, teacher, student, target_user):
        for user in (teacher, student):
            client = client_for(user, school)
            assert client.get(membership_url(school)).status_code == 403
            response = client.post(
                membership_url(school),
                {"user_id": target_user.id, "role": "STUDENT", "status": "ACTIVE"},
                format="json",
            )
            assert response.status_code == 403

    def test_authorized_staff_can_list_memberships(self, school, staff):
        client = client_for(staff, school)
        response = client.get(membership_url(school))
        assert response.status_code == 200
        assert response.json()

    def test_teacher_cannot_read_membership_detail(self, school, teacher):
        membership = InstitutionMembership.all_objects.get(user=teacher, institution=school)
        client = client_for(teacher, school)
        assert client.get(membership_url(school, membership.id)).status_code == 403


@pytest.mark.django_db
class TestMembershipRoleAuthorization:
    def test_authorized_staff_can_create_teacher(self, school, staff, target_user):
        client = client_for(staff, school)
        response = client.post(
            membership_url(school),
            {"user_id": target_user.id, "role": "TEACHER", "status": "ACTIVE"},
            format="json",
        )
        assert response.status_code == 201
        assert response.json()["role"] == "TEACHER"

    def test_authorized_staff_cannot_create_head_teacher(self, school, staff, target_user):
        client = client_for(staff, school)
        response = client.post(
            membership_url(school),
            {"user_id": target_user.id, "role": "HEAD_TEACHER", "status": "ACTIVE"},
            format="json",
        )
        assert response.status_code == 403
        assert not InstitutionMembership.all_objects.filter(
            user=target_user, institution=school, role=UserRole.HEAD_TEACHER
        ).exists()

    def test_staff_cannot_elevate_self(self, school, staff):
        client = client_for(staff, school)
        response = client.post(
            membership_url(school),
            {"user_id": staff.id, "role": "HEAD_TEACHER", "status": "ACTIVE"},
            format="json",
        )
        assert response.status_code == 403

    def test_head_teacher_can_create_head_teacher(self, school, head, target_user):
        client = client_for(head, school)
        response = client.post(
            membership_url(school),
            {"user_id": target_user.id, "role": "HEAD_TEACHER", "status": "ACTIVE"},
            format="json",
        )
        assert response.status_code == 201
        assert response.json()["role"] == "HEAD_TEACHER"

    def test_coaching_center_rejects_head_teacher(self, coaching, director_coaching, target_user):
        client = client_for(director_coaching, coaching)
        response = client.post(
            membership_url(coaching),
            {"user_id": target_user.id, "role": "HEAD_TEACHER", "status": "ACTIVE"},
            format="json",
        )
        assert response.status_code == 400
        assert "HEAD_TEACHER" in str(response.json()["error"])

    def test_school_rejects_coaching_director(self, school, head, target_user):
        client = client_for(head, school)
        response = client.post(
            membership_url(school),
            {"user_id": target_user.id, "role": "COACHING_DIRECTOR", "status": "ACTIVE"},
            format="json",
        )
        assert response.status_code == 400


@pytest.mark.django_db
class TestMembershipTenantAndStatusAuthorization:
    def test_cross_tenant_membership_is_not_visible(self, school, head, coaching_membership):
        client = client_for(head, school)
        response = client.get(membership_url(school, coaching_membership.id))
        assert response.status_code == 404

    def test_cross_tenant_institution_requires_membership(self, coaching, head):
        client = client_for(head, coaching)
        # Head belongs to the school, not the coaching center.
        response = client.get(membership_url(coaching))
        assert response.status_code == 403

    def test_staff_can_change_membership_status(self, school, staff, teacher):
        membership = InstitutionMembership.all_objects.get(user=teacher, institution=school)
        client = client_for(staff, school)
        response = client.patch(
            membership_url(school, membership.id), {"status": "SUSPENDED"}, format="json"
        )
        assert response.status_code == 200
        assert response.json()["status"] == "SUSPENDED"

    def test_approve_and_reject_require_manager(self, school, head, target_user):
        client = client_for(head, school)

        pending_one = add_institution_membership(
            user=target_user,
            institution=school,
            role=UserRole.TEACHER,
            status=MembershipStatus.PENDING,
        )
        approved = client.post(membership_url(school, pending_one.id) + "approve/")
        assert approved.status_code == 200
        assert approved.json()["status"] == "ACTIVE"

        second_user = _user("+8801811200007", "Second Pending")
        pending_two = add_institution_membership(
            user=second_user,
            institution=school,
            role=UserRole.TEACHER,
            status=MembershipStatus.PENDING,
        )
        rejected = client.post(
            membership_url(school, pending_two.id) + "reject/",
            {"reason": "Incomplete documents"},
            format="json",
        )
        assert rejected.status_code == 200
