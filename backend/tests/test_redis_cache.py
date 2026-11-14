"""Tests for Redis cache configuration and multi-tenant key schema."""

from django.core.cache import cache
from django.test import SimpleTestCase


class RedisCacheConfigurationTests(SimpleTestCase):
    def test_cache_set_and_get(self):
        """Basic cache operations function correctly."""
        cache.set("test_key", "test_value", 60)
        self.assertEqual(cache.get("test_key"), "test_value")

    def test_tenant_key_scoping_convention(self):
        """Tenant keys adhere to multi-tenant namespacing."""
        tenant_1_key = "as:dev:t_101:periods"
        tenant_2_key = "as:dev:t_102:periods"

        cache.set(tenant_1_key, ["P1", "P2"], 60)
        cache.set(tenant_2_key, ["P1", "P2", "P3", "P4"], 60)

        self.assertEqual(len(cache.get(tenant_1_key)), 2)
        self.assertEqual(len(cache.get(tenant_2_key)), 4)

    def test_cache_delete(self):
        """Cache deletion invalidates keys."""
        cache.set("ephemeral_key", "data", 60)
        cache.delete("ephemeral_key")
        self.assertIsNone(cache.get("ephemeral_key"))
