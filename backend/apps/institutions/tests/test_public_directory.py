"""Anonymous registration directory tests (privacy-safe)."""

import pytest
from rest_framework.test import APIClient

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType


@pytest.mark.django_db
class TestPublicInstitutionDirectory:
    @pytest.fixture(autouse=True)
    def setup(self):
        self.client = APIClient()
        self.active = Institution.objects.create(
            name="Green Valley High School",
            code="gvhs",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.ACTIVE,
            contact_phone="+8801700112233",
            contact_email="admin@example.com",
        )
        self.pending = Institution.objects.create(
            name="Pending Academy",
            code="pending-ac",
            institution_type=InstitutionType.SCHOOL,
            status=InstitutionStatus.PENDING,
        )

    def test_anonymous_can_list_only_active_tenants(self):
        response = self.client.get("/api/v1/institutions/public/")
        assert response.status_code == 200
        rows = response.json()
        assert [row["code"] if "code" in row else row["name"] for row in rows] == [
            "Green Valley High School"
        ]

    def test_public_payload_exposes_no_contact_or_settings(self):
        row = self.client.get("/api/v1/institutions/public/").json()[0]
        assert set(row) == {"id", "name", "institution_type", "institution_type_display"}
        assert "contact_phone" not in row
        assert "contact_email" not in row
        assert "settings" not in row
