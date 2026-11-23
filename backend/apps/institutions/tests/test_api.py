"""Authentication, authorization and tenancy tests for Institution APIs."""

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType
from apps.users.models import MembershipStatus, User, UserRole
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token


@pytest.mark.django_db
class TestInstitutionAPI:
    @pytest.fixture(autouse=True)
    def setup(self):
        self.client = APIClient()
        self.school = Institution.objects.create(
            name="Green Valley High School",
            code="gvhs",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.ACTIVE,
        )
        self.coaching = Institution.objects.create(
            name="Apex Coaching Academy",
            code="apex-ca",
            institution_type=InstitutionType.COACHING_CENTER,
            status=InstitutionStatus.ACTIVE,
        )
        self.other_school = Institution.objects.create(
            name="Other School",
            code="other-school",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.ACTIVE,
        )
        self.staff = User.objects.create_superuser(
            phone_number="01730000001", pin="5829", name="Platform Owner"
        )
        self.head = User.objects.create_user(
            phone_number="01730000002", pin="5829", name="Head Teacher"
        )
        add_institution_membership(
            user=self.head,
            institution=self.school,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
            is_primary=True,
        )
        self.teacher = User.objects.create_user(
            phone_number="01730000003", pin="5829", name="Teacher"
        )
        add_institution_membership(
            user=self.teacher,
            institution=self.school,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )
        self.other_head = User.objects.create_user(
            phone_number="01730000004", pin="5829", name="Other Head"
        )
        add_institution_membership(
            user=self.other_head,
            institution=self.other_school,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )

    def auth(self, user, institution=None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {create_access_token(user)}"}
        if institution is not None:
            headers["HTTP_X_INSTITUTION_ID"] = str(institution.id)
        self.client.credentials(**headers)
        return self.client

    def _create_payload(self, code="bca-01"):
        return {
            "name": "Barisal Cadet Academy",
            "code": code,
            "institution_type": "SCHOOL",
            "contact_phone": "+8801700112233",
            "contact_email": "admin@bca.edu.bd",
            "address": "Barisal, Bangladesh",
            "settings": {"periods_per_day": 7},
        }

    def test_anonymous_institution_access_is_rejected(self):
        assert self.client.get("/api/v1/institutions/").status_code == 401
        assert (
            self.client.post(
                "/api/v1/institutions/", self._create_payload(), format="json"
            ).status_code
            == 401
        )
        assert self.client.get(f"/api/v1/institutions/{self.school.id}/").status_code == 401
        assert (
            self.client.patch(
                f"/api/v1/institutions/{self.school.id}/", {"name": "Hijacked"}, format="json"
            ).status_code
            == 401
        )
        assert not Institution.objects.filter(code="bca-01").exists()

    def test_teacher_cannot_use_platform_directory_or_create(self):
        self.auth(self.teacher, self.school)
        assert self.client.get("/api/v1/institutions/").status_code == 403
        assert (
            self.client.post(
                "/api/v1/institutions/", self._create_payload(), format="json"
            ).status_code
            == 403
        )

    def test_platform_staff_can_list_filter_and_create(self):
        self.auth(self.staff)
        listed = self.client.get("/api/v1/institutions/")
        assert listed.status_code == status.HTTP_200_OK
        assert len(listed.json()) >= 3

        filtered = self.client.get("/api/v1/institutions/?type=COACHING_CENTER")
        assert filtered.status_code == status.HTTP_200_OK
        assert len(filtered.json()) == 1
        assert filtered.json()[0]["code"] == "apex-ca"

        created = self.client.post("/api/v1/institutions/", self._create_payload(), format="json")
        assert created.status_code == status.HTTP_201_CREATED
        assert created.json()["code"] == "bca-01"
        assert Institution.objects.filter(code="bca-01").exists()

        duplicate = self.client.post(
            "/api/v1/institutions/", self._create_payload(code="gvhs"), format="json"
        )
        assert duplicate.status_code == status.HTTP_400_BAD_REQUEST

    def test_member_can_read_own_institution_by_id_and_code(self):
        self.auth(self.teacher, self.school)
        by_id = self.client.get(f"/api/v1/institutions/{self.school.id}/")
        assert by_id.status_code == status.HTTP_200_OK
        assert by_id.json()["name"] == "Green Valley High School"

        by_code = self.client.get("/api/v1/institutions/gvhs/")
        assert by_code.status_code == status.HTTP_200_OK
        assert by_code.json()["id"] == self.school.id

    def test_cross_tenant_institution_is_not_disclosed(self):
        self.auth(self.head, self.school)
        assert self.client.get(f"/api/v1/institutions/{self.other_school.id}/").status_code == 404
        assert self.client.get("/api/v1/institutions/other-school/").status_code == 404

    def test_head_teacher_updates_only_own_profile(self):
        self.auth(self.head, self.school)
        own = self.client.patch(
            f"/api/v1/institutions/{self.school.id}/",
            {"name": "Green Valley Updated"},
            format="json",
        )
        assert own.status_code == status.HTTP_200_OK
        self.school.refresh_from_db()
        assert self.school.name == "Green Valley Updated"

        other = self.client.patch(
            f"/api/v1/institutions/{self.other_school.id}/",
            {"name": "Hijacked"},
            format="json",
        )
        assert other.status_code == status.HTTP_404_NOT_FOUND
        self.other_school.refresh_from_db()
        assert self.other_school.name == "Other School"

    def test_teacher_cannot_update_institution_profile(self):
        self.auth(self.teacher, self.school)
        response = self.client.patch(
            f"/api/v1/institutions/{self.school.id}/", {"name": "Hijacked"}, format="json"
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN
        self.school.refresh_from_db()
        assert self.school.name == "Green Valley High School"

    def test_platform_staff_can_update_any_institution(self):
        self.auth(self.staff)
        response = self.client.patch(
            f"/api/v1/institutions/{self.other_school.id}/",
            {"name": "Managed By Owner"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        self.other_school.refresh_from_db()
        assert self.other_school.name == "Managed By Owner"

    def test_current_tenant_requires_authentication(self):
        assert self.client.get("/api/v1/institutions/current/").status_code == 401

    def test_current_tenant_scoped_member_and_unscoped(self):
        self.auth(self.teacher, self.school)
        scoped = self.client.get("/api/v1/institutions/current/")
        assert scoped.status_code == status.HTTP_200_OK
        assert scoped.json()["data"]["tenant"]["code"] == "gvhs"

        self.client.credentials()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {create_access_token(self.teacher)}")
        auto_selected = self.client.get("/api/v1/institutions/current/")
        assert auto_selected.status_code == status.HTTP_200_OK
        assert auto_selected.json()["data"]["tenant"]["code"] == "gvhs"

        self.client.credentials()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {create_access_token(self.staff)}")
        unscoped = self.client.get("/api/v1/institutions/current/")
        assert unscoped.status_code == status.HTTP_200_OK
        assert unscoped.json()["data"]["tenant"] is None

    def test_current_tenant_rejects_non_member_scope(self):
        self.auth(self.teacher, self.other_school)
        assert self.client.get("/api/v1/institutions/current/").status_code in (
            status.HTTP_403_FORBIDDEN,
            status.HTTP_404_NOT_FOUND,
        )

    def test_current_tenant_invalid_header_returns_404(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {create_access_token(self.teacher)}")
        response = self.client.get("/api/v1/institutions/current/", HTTP_X_INSTITUTION_ID="88888")
        assert response.status_code == status.HTTP_404_NOT_FOUND
