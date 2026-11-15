"""Tests for TenantMiddleware (tenant resolution, validation, isolation)."""

import pytest
from django.contrib.auth import get_user_model
from django.http import HttpResponse
from django.test import RequestFactory

from apps.institutions.context import clear_current_tenant, get_current_tenant_id
from apps.institutions.middleware import TenantMiddleware
from apps.institutions.models import Institution, InstitutionStatus

User = get_user_model()


@pytest.mark.django_db
class TestTenantMiddleware:
    @pytest.fixture(autouse=True)
    def setup(self):
        clear_current_tenant()
        self.factory = RequestFactory()
        self.active_inst = Institution.objects.create(name="Active School", code="act-01")
        self.suspended_inst = Institution.objects.create(
            name="Suspended School",
            code="susp-01",
            status=InstitutionStatus.SUSPENDED,
        )

        def dummy_get_response(request):
            response = HttpResponse("OK")
            # Verify request attributes inside the view execution
            response._tenant_inside = getattr(request, "tenant", None)
            response._tenant_id_inside = getattr(request, "tenant_id", None)
            response._active_ctx_inside = get_current_tenant_id()
            return response

        self.middleware = TenantMiddleware(dummy_get_response)

    def test_request_with_valid_institution_header(self):
        request = self.factory.get("/api/v1/test/", HTTP_X_INSTITUTION_ID=str(self.active_inst.id))
        response = self.middleware(request)

        assert response.status_code == 200
        assert response._tenant_inside == self.active_inst
        assert response._tenant_id_inside == self.active_inst.id
        assert response._active_ctx_inside == self.active_inst.id
        assert response["X-Institution-ID"] == str(self.active_inst.id)

        # Confirm context cleared after response
        assert get_current_tenant_id() is None

    def test_request_with_invalid_header_format(self):
        request = self.factory.get("/api/v1/test/", HTTP_X_INSTITUTION_ID="not-an-int")
        response = self.middleware(request)

        assert response.status_code == 400
        assert get_current_tenant_id() is None

    def test_request_with_nonexistent_institution(self):
        request = self.factory.get("/api/v1/test/", HTTP_X_INSTITUTION_ID="999999")
        response = self.middleware(request)

        assert response.status_code == 404
        assert get_current_tenant_id() is None

    def test_request_with_suspended_institution(self):
        request = self.factory.get(
            "/api/v1/test/", HTTP_X_INSTITUTION_ID=str(self.suspended_inst.id)
        )
        response = self.middleware(request)

        assert response.status_code == 403
        assert get_current_tenant_id() is None

    def test_authenticated_user_with_memberships_forbidden_access(self):
        user = User.objects.create_user(phone_number="01711000081", pin="5829")
        other_inst = Institution.objects.create(name="Other School", code="oth-sch")
        from apps.users.models import InstitutionMembership, UserRole

        InstitutionMembership.objects.create(
            institution=other_inst, user=user, role=UserRole.TEACHER
        )

        request = self.factory.get("/api/v1/test/", HTTP_X_INSTITUTION_ID=str(self.active_inst.id))
        request.user = user

        response = self.middleware(request)
        assert response.status_code == 403
        assert get_current_tenant_id() is None

    def test_authenticated_user_with_authorized_membership(self):
        user = User.objects.create_user(phone_number="01711000082", pin="5829")
        from apps.users.models import InstitutionMembership, UserRole

        InstitutionMembership.objects.create(
            institution=self.active_inst, user=user, role=UserRole.TEACHER
        )

        request = self.factory.get("/api/v1/test/", HTTP_X_INSTITUTION_ID=str(self.active_inst.id))
        request.user = user

        response = self.middleware(request)
        assert response.status_code == 200
        assert response["X-Institution-ID"] == str(self.active_inst.id)
        assert get_current_tenant_id() is None

    def test_superuser_bypasses_membership_check(self):
        admin = User.objects.create_superuser(phone_number="01711000083", pin="5829")
        request = self.factory.get("/api/v1/test/", HTTP_X_INSTITUTION_ID=str(self.active_inst.id))
        request.user = admin

        response = self.middleware(request)
        assert response.status_code == 200
        assert response["X-Institution-ID"] == str(self.active_inst.id)
        assert get_current_tenant_id() is None

    def test_unscoped_request_has_no_tenant(self):
        request = self.factory.get("/api/v1/test/")
        response = self.middleware(request)

        assert response.status_code == 200
        assert response._tenant_inside is None
        assert "X-Institution-ID" not in response
        assert get_current_tenant_id() is None
