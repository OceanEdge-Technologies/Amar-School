"""Tests for D14 multi-tenant cache keys."""

from apps.institutions.cache import build_tenant_cache_key
from apps.institutions.context import clear_current_tenant, tenant_context


class TestTenantCacheKeys:
    def test_explicit_tenant_id(self):
        key = build_tenant_cache_key(
            domain="academic",
            identifier="class_7_attendance",
            tenant_id=12,
            environment="production",
        )
        assert key == "as:production:12:academic:class_7_attendance"

    def test_tenant_id_from_active_context(self):
        clear_current_tenant()
        with tenant_context(45):
            key = build_tenant_cache_key(
                domain="students",
                identifier="summary_101",
                environment="testing",
            )
            assert key == "as:testing:45:students:summary_101"

    def test_global_cache_key_when_unscoped(self):
        clear_current_tenant()
        key = build_tenant_cache_key(
            domain="system",
            identifier="feature_flags",
            environment="development",
        )
        assert key == "as:development:global:system:feature_flags"
