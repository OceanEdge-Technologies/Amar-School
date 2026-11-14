"""Automated tests verifying cross-institution data isolation (TEN-004 to TEN-008)."""

import pytest
from django.db import connection, models

from apps.institutions.context import clear_current_tenant, tenant_context
from apps.institutions.exceptions import (
    CrossTenantAccessError,
    CrossTenantWriteError,
    TenantRequiredError,
)
from apps.institutions.models import Institution, TenantScopedModel


class DummyTenantRecord(TenantScopedModel):
    """Concrete model used strictly for testing tenant isolation mechanisms."""

    title = models.CharField(max_length=100)

    class Meta:
        app_label = "institutions"
        db_table = "test_dummy_tenant_records"


@pytest.fixture(scope="module")
def setup_test_table(django_db_setup, django_db_blocker):
    with django_db_blocker.unblock():
        table_name = DummyTenantRecord._meta.db_table
        with connection.schema_editor() as editor:
            if table_name in connection.introspection.table_names():
                editor.delete_model(DummyTenantRecord)
            editor.create_model(DummyTenantRecord)
        yield
        with connection.schema_editor() as editor:
            if table_name in connection.introspection.table_names():
                editor.delete_model(DummyTenantRecord)


@pytest.mark.django_db
class TestTenantIsolation:
    @pytest.fixture(autouse=True)
    def setup_data(self, setup_test_table):
        clear_current_tenant()
        self.school_a = Institution.objects.create(name="School A", code="school-a")
        self.school_b = Institution.objects.create(name="School B", code="school-b")

        with tenant_context(self.school_a.id):
            self.rec_a1 = DummyTenantRecord.objects.create(title="Record A1")
            self.rec_a2 = DummyTenantRecord.objects.create(title="Record A2")

        with tenant_context(self.school_b.id):
            self.rec_b1 = DummyTenantRecord.objects.create(title="Record B1")

        clear_current_tenant()

    def test_queries_scoped_strictly_to_active_tenant(self):
        # When scoped to School A, only School A records are returned
        with tenant_context(self.school_a.id):
            records = list(DummyTenantRecord.objects.all())
            titles = [r.title for r in records]
            assert "Record A1" in titles
            assert "Record A2" in titles
            assert "Record B1" not in titles
            assert len(records) == 2

        # When scoped to School B, only School B records are returned
        with tenant_context(self.school_b.id):
            records = list(DummyTenantRecord.objects.all())
            titles = [r.title for r in records]
            assert "Record B1" in titles
            assert "Record A1" not in titles
            assert "Record A2" not in titles
            assert len(records) == 1

    def test_cross_tenant_filter_by_id_returns_none(self):
        # Worked example PRD line 91:
        # A student record with institution_id = 10 must not appear in a query for institution 20
        with tenant_context(self.school_a.id):
            # Attempting to fetch School B's record returns None
            record = DummyTenantRecord.objects.filter(id=self.rec_b1.id).first()
            assert record is None

    def test_unscoped_query_without_tenant_context_returns_none_by_default(self):
        # Deny-by-default to prevent accidental cross-tenant data leaks
        clear_current_tenant()
        records = list(DummyTenantRecord.objects.all())
        assert len(records) == 0

    def test_explicit_unscoped_manager_returns_all_tenants(self):
        clear_current_tenant()
        all_records = list(DummyTenantRecord.all_objects.all())
        assert len(all_records) == 3

        # Via queryset .unscoped()
        unscoped_records = list(DummyTenantRecord.objects.unscoped().all())
        assert len(unscoped_records) == 3

    def test_save_without_tenant_context_raises_error(self):
        clear_current_tenant()
        with pytest.raises(TenantRequiredError):
            DummyTenantRecord.objects.create(title="Orphan Record")

    def test_cross_tenant_write_attempt_raises_error(self):
        with tenant_context(self.school_a.id):
            # Attempting to save a record assigned to school_b while in school_a context
            record = DummyTenantRecord(title="Malicious Write", institution=self.school_b)
            with pytest.raises(CrossTenantWriteError):
                record.save()

    def test_cross_tenant_delete_attempt_raises_error(self):
        with tenant_context(self.school_a.id):
            # Attempting to delete school_b record while scoped to school_a
            with pytest.raises(CrossTenantAccessError):
                self.rec_b1.delete()

    def test_auto_assign_institution_id_from_context(self):
        with tenant_context(self.school_b.id):
            new_rec = DummyTenantRecord.objects.create(title="Auto Scoped")
            assert new_rec.institution_id == self.school_b.id
            assert new_rec.institution == self.school_b

    def test_for_tenant_explicit_scoping(self):
        clear_current_tenant()
        records_a = list(
            DummyTenantRecord.all_objects.all().filter(institution_id=self.school_a.id)
        )
        assert len(records_a) == 2

    def test_delete_within_valid_tenant_context(self):
        with tenant_context(self.school_a.id):
            to_delete = DummyTenantRecord.objects.create(title="Temporary")
            rec_id = to_delete.id
            to_delete.delete()
            assert not DummyTenantRecord.objects.filter(id=rec_id).exists()
