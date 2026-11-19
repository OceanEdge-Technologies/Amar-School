"""Authentication and authorization tests for the user list/detail APIs (OCE-122)."""

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.institutions.models import Institution
from apps.users.models import MembershipStatus, User, UserRole, UserStatus
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token


@pytest.fixture
def client():
    return APIClient()


@pytest.fixture
def institution(db):
    return Institution.objects.create(name="Auth Test School", code="auth-test-school")


@pytest.fixture
def owner(db):
    return User.objects.create_user(phone_number="01711000001", pin="5829", name="Account Owner")


@pytest.fixture
def other_user(db):
    return User.objects.create_user(phone_number="01711000002", pin="5829", name="Other Account")


@pytest.fixture
def teacher(institution):
    user = User.objects.create_user(phone_number="01711000003", pin="5829", name="Teacher Account")
    add_institution_membership(
        user=user,
        institution=institution,
        role=UserRole.TEACHER,
        status=MembershipStatus.ACTIVE,
    )
    return user


@pytest.fixture
def staff(db):
    return User.objects.create_superuser(
        phone_number="01711000004", pin="5829", name="Platform Staff"
    )


def authenticate(client, user):
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {create_access_token(user)}")


@pytest.mark.django_db
@pytest.mark.parametrize("method", ["get", "post", "patch"])
def test_anonymous_user_api_access_is_rejected(client, owner, method):
    url = "/api/v1/users/" if method == "post" else f"/api/v1/users/{owner.id}/"
    payload = (
        {"phone_number": "01811000009", "pin": "6821", "name": "Anonymous"}
        if method == "post"
        else {"name": "Anonymous"}
    )
    response = getattr(client, method)(url, payload, format="json")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    assert owner.phone_number not in response.content.decode()


@pytest.mark.django_db
def test_anonymous_user_list_is_rejected(client, owner):
    response = client.get("/api/v1/users/")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    assert owner.phone_number not in response.content.decode()


@pytest.mark.django_db
def test_teacher_cannot_list_or_create_users(client, teacher):
    authenticate(client, teacher)

    list_response = client.get("/api/v1/users/")
    assert list_response.status_code == status.HTTP_403_FORBIDDEN

    create_response = client.post(
        "/api/v1/users/",
        {"phone_number": "01811000009", "pin": "6821", "name": "Should Not Exist"},
        format="json",
    )
    assert create_response.status_code == status.HTTP_403_FORBIDDEN
    assert not User.objects.filter(phone_number="+8801811000009").exists()


@pytest.mark.django_db
def test_teacher_cannot_read_or_update_other_users(client, teacher, other_user):
    authenticate(client, teacher)

    detail_response = client.get(f"/api/v1/users/{other_user.id}/")
    assert detail_response.status_code == status.HTTP_404_NOT_FOUND

    phone_response = client.get(f"/api/v1/users/{other_user.phone_number}/")
    assert phone_response.status_code == status.HTTP_404_NOT_FOUND

    patch_response = client.patch(
        f"/api/v1/users/{other_user.id}/", {"name": "Hijacked"}, format="json"
    )
    assert patch_response.status_code == status.HTTP_404_NOT_FOUND
    other_user.refresh_from_db()
    assert other_user.name == "Other Account"


@pytest.mark.django_db
def test_user_can_read_own_detail_by_id_and_phone(client, owner):
    authenticate(client, owner)

    by_id = client.get(f"/api/v1/users/{owner.id}/")
    assert by_id.status_code == status.HTTP_200_OK
    assert by_id.json()["phone_number"] == owner.phone_number

    by_phone = client.get(f"/api/v1/users/{owner.phone_number}/")
    assert by_phone.status_code == status.HTTP_200_OK
    assert by_phone.json()["id"] == owner.id


@pytest.mark.django_db
def test_user_can_update_own_name_but_not_status_or_phone(client, owner):
    authenticate(client, owner)

    name_response = client.patch(
        f"/api/v1/users/{owner.id}/", {"name": "Updated Owner"}, format="json"
    )
    assert name_response.status_code == status.HTTP_200_OK
    assert name_response.json()["name"] == "Updated Owner"

    status_response = client.patch(
        f"/api/v1/users/{owner.id}/", {"status": UserStatus.SUSPENDED}, format="json"
    )
    assert status_response.status_code == status.HTTP_403_FORBIDDEN
    owner.refresh_from_db()
    assert owner.status == UserStatus.ACTIVE

    phone_response = client.patch(
        f"/api/v1/users/{owner.id}/", {"phone_number": "01811000008"}, format="json"
    )
    assert phone_response.status_code == status.HTTP_200_OK
    owner.refresh_from_db()
    assert owner.phone_number == "+8801711000001"


@pytest.mark.django_db
def test_platform_staff_can_list_read_and_update_users(client, staff, other_user):
    authenticate(client, staff)

    list_response = client.get("/api/v1/users/")
    assert list_response.status_code == status.HTTP_200_OK
    listed_phones = {item["phone_number"] for item in list_response.json()}
    assert other_user.phone_number in listed_phones

    detail_response = client.get(f"/api/v1/users/{other_user.id}/")
    assert detail_response.status_code == status.HTTP_200_OK
    assert detail_response.json()["id"] == other_user.id

    status_response = client.patch(
        f"/api/v1/users/{other_user.id}/",
        {"status": UserStatus.SUSPENDED},
        format="json",
    )
    assert status_response.status_code == status.HTTP_200_OK
    assert status_response.json()["status"] == UserStatus.SUSPENDED
    other_user.refresh_from_db()
    assert other_user.status == UserStatus.SUSPENDED


@pytest.mark.django_db
def test_public_registration_endpoint_remains_unauthenticated(client):
    response = client.post(
        "/api/v1/auth/register/",
        {"phone_number": "01811000007", "pin": "6821", "name": "New Registrant"},
        format="json",
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.status_code not in (
        status.HTTP_401_UNAUTHORIZED,
        status.HTTP_403_FORBIDDEN,
    )
