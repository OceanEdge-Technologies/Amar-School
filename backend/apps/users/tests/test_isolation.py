"""Tests for multi-tenant isolation of InstitutionMembership (TEN-004 to TEN-008)."""

import pytest

from apps.institutions.context import clear_current_tenant, tenant_context
from apps.institutions.exceptions import (
    CrossTenantAccessError,
    CrossTenantWriteError,
    TenantRequiredError,
)
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, User, UserRole


@pytest.mark.django_db
class TestMembershipTenantIsolation:
    @pytest.fixture(autouse=True)
    def setup(self):
        clear_current_tenant()
        self.inst_a = Institution.objects.create(name="School Alpha", code="alpha")
        self.inst_b = Institution.objects.create(name="School Beta", code="beta")

        self.user_a = User.objects.create_user(phone_number="01711111111", pin="5829")
        self.user_b = User.objects.create_user(phone_number="01722222222", pin="5829")

        with tenant_context(self.inst_a.id):
            self.m_a1 = InstitutionMembership.objects.create(
                institution=self.inst_a, user=self.user_a, role=UserRole.TEACHER
            )

        with tenant_context(self.inst_b.id):
            self.m_b1 = InstitutionMembership.objects.create(
                institution=self.inst_b, user=self.user_b, role=UserRole.STUDENT
            )

        clear_current_tenant()

    def test_membership_queries_strictly_scoped_to_active_tenant(self):
        with tenant_context(self.inst_a.id):
            records = list(InstitutionMembership.objects.all())
            assert len(records) == 1
            assert records[0].id == self.m_a1.id

        with tenant_context(self.inst_b.id):
            records = list(InstitutionMembership.objects.all())
            assert len(records) == 1
            assert records[0].id == self.m_b1.id

    def test_cross_tenant_filter_by_id_returns_none(self):
        with tenant_context(self.inst_a.id):
            # Attempt to query Institution B's membership while scoped to Institution A
            record = InstitutionMembership.objects.filter(id=self.m_b1.id).first()
            assert record is None

    def test_unscoped_query_returns_none_by_default(self):
        clear_current_tenant()
        records = list(InstitutionMembership.objects.all())
        assert len(records) == 0

    def test_unscoped_manager_returns_all_memberships(self):
        clear_current_tenant()
        all_records = list(InstitutionMembership.all_objects.all())
        assert len(all_records) == 2

        unscoped_records = list(InstitutionMembership.objects.unscoped().all())
        assert len(unscoped_records) == 2

    def test_save_membership_without_context_or_institution_fails(self):
        clear_current_tenant()
        with pytest.raises(TenantRequiredError):
            InstitutionMembership.objects.create(user=self.user_a, role=UserRole.TEACHER)

    def test_cross_tenant_write_attempt_raises_error(self):
        with tenant_context(self.inst_a.id):
            # Attempting to assign membership to inst_b while scoped to inst_a
            mem = InstitutionMembership(
                institution=self.inst_b, user=self.user_a, role=UserRole.STUDENT
            )
            with pytest.raises(CrossTenantWriteError):
                mem.save()

    def test_cross_tenant_delete_attempt_raises_error(self):
        with tenant_context(self.inst_a.id):
            # Attempting to delete inst_b membership while scoped to inst_a
            with pytest.raises(CrossTenantAccessError):
                self.m_b1.delete()
