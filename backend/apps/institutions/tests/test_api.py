"""Tests for Institution API endpoints."""

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType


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

    def test_list_institutions(self):
        response = self.client.get("/api/v1/institutions/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert len(data) >= 2

    def test_filter_institutions_by_type(self):
        response = self.client.get("/api/v1/institutions/?type=COACHING_CENTER")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert len(data) == 1
        assert data[0]["code"] == "apex-ca"

    def test_filter_institutions_by_status(self):
        response = self.client.get("/api/v1/institutions/?status=ACTIVE")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert len(data) >= 2

    def test_current_tenant_endpoint_with_invalid_tenant_header_returns_404(self):
        response = self.client.get(
            "/api/v1/institutions/current/",
            HTTP_X_INSTITUTION_ID="88888",
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_create_institution(self):
        payload = {
            "name": "Barisal Cadet Academy",
            "code": "bca-01",
            "institution_type": "SCHOOL",
            "contact_phone": "+8801700112233",
            "contact_email": "admin@bca.edu.bd",
            "address": "Barisal, Bangladesh",
            "settings": {"periods_per_day": 7},
        }
        response = self.client.post("/api/v1/institutions/", payload, format="json")
        assert response.status_code == status.HTTP_201_CREATED
        data = response.json()
        assert data["code"] == "bca-01"
        assert data["institution_type_display"] == "School"
        assert Institution.objects.filter(code="bca-01").exists()

    def test_create_institution_duplicate_code_fails(self):
        payload = {
            "name": "Duplicate Code Academy",
            "code": "gvhs",
            "institution_type": "SCHOOL",
        }
        response = self.client.post("/api/v1/institutions/", payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_retrieve_institution_by_id(self):
        response = self.client.get(f"/api/v1/institutions/{self.school.id}/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["name"] == "Green Valley High School"

    def test_retrieve_institution_by_code(self):
        response = self.client.get("/api/v1/institutions/apex-ca/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["name"] == "Apex Coaching Academy"

    def test_current_tenant_endpoint_when_scoped(self):
        response = self.client.get(
            "/api/v1/institutions/current/",
            HTTP_X_INSTITUTION_ID=str(self.school.id),
        )
        assert response.status_code == status.HTTP_200_OK
        payload = response.json()
        assert payload["data"]["is_scoped"] is True
        assert payload["data"]["tenant_id"] == self.school.id
        assert payload["data"]["tenant"]["code"] == "gvhs"
        assert "request_id" in payload["meta"]

    def test_current_tenant_endpoint_when_unscoped(self):
        response = self.client.get("/api/v1/institutions/current/")
        assert response.status_code == status.HTTP_200_OK
        payload = response.json()
        assert payload["data"]["is_scoped"] is False
        assert payload["data"]["tenant_id"] is None
        assert payload["data"]["tenant"] is None
