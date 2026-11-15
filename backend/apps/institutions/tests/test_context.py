"""Tests for tenant context management and isolation."""

import pytest

from apps.institutions.context import (
    clear_current_tenant,
    get_current_tenant,
    get_current_tenant_id,
    set_current_tenant,
    tenant_context,
)
from apps.institutions.models import Institution


@pytest.mark.django_db
class TestTenantContext:
    def test_set_and_clear_current_tenant_by_id(self):
        clear_current_tenant()
        assert get_current_tenant_id() is None
        assert get_current_tenant() is None

        set_current_tenant(42)
        assert get_current_tenant_id() == 42
        assert get_current_tenant() is None

        clear_current_tenant()
        assert get_current_tenant_id() is None

    def test_set_and_clear_current_tenant_by_instance(self):
        clear_current_tenant()
        inst = Institution.objects.create(name="School Context Test", code="ctx-test")

        set_current_tenant(inst)
        assert get_current_tenant_id() == inst.id
        assert get_current_tenant() == inst

        clear_current_tenant()
        assert get_current_tenant_id() is None
        assert get_current_tenant() is None

    def test_tenant_context_manager(self):
        clear_current_tenant()
        set_current_tenant(10)

        with tenant_context(20) as active_id:
            assert active_id == 20
            assert get_current_tenant_id() == 20

            # Nested context
            with tenant_context(30) as nested_id:
                assert nested_id == 30
                assert get_current_tenant_id() == 30

            assert get_current_tenant_id() == 20

        # Restores initial
        assert get_current_tenant_id() == 10
        clear_current_tenant()

    def test_tenant_context_manager_restores_on_exception(self):
        clear_current_tenant()
        set_current_tenant(5)

        with pytest.raises(RuntimeError):
            with tenant_context(99):
                assert get_current_tenant_id() == 99
                raise RuntimeError("Boom")

        assert get_current_tenant_id() == 5
        clear_current_tenant()
