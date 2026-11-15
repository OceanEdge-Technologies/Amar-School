"""Comprehensive test suite for Redis Cache Layer and Invalidation Contracts (D14, OCE-75)."""

import unittest.mock as mock

import pytest
from django.test import RequestFactory, SimpleTestCase, TestCase
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.health import cache_health_check, readiness_check
from apps.common.cache import (
    TTL_LONG,
    TTL_MEDIUM,
    TTL_SHORT,
    TTL_STANDARD,
    TTL_VERY_LONG,
    TTL_VERY_SHORT,
    CacheKeyValidationError,
    SensitiveDataCacheError,
    build_invalidation_pattern,
    build_tenant_cache_key,
    cache_service,
    cached_result,
    cached_tenant_response,
    validate_cache_key,
)
from apps.common.cache.signals import invalidate_tenant_cache_on_model_change
from apps.institutions.context import clear_current_tenant, tenant_context
from apps.institutions.models import Institution, InstitutionType


class TestCacheKeyConventions(SimpleTestCase):
    """Test multi-tenant key schema generation and validation (D14)."""

    def setUp(self):
        clear_current_tenant()
        cache_service.metrics.reset()

    def test_explicit_tenant_key_generation(self):
        key = build_tenant_cache_key("academics", "periods", tenant_id=10, environment="production")
        assert key == "as:production:10:academics:periods"

    def test_tenant_key_from_context(self):
        with tenant_context(42):
            key = build_tenant_cache_key("grades", "report_card_1", environment="dev")
            assert key == "as:dev:42:grades:report_card_1"

    def test_global_unscoped_key(self):
        key = build_tenant_cache_key("system", "health", tenant_id=None, environment="test")
        assert key == "as:test:global:system:health"

    def test_key_validation_success(self):
        validate_cache_key("as:dev:10:academics:periods")
        validate_cache_key("as:staging:global:system:features")

    def test_key_validation_invalid_schema(self):
        with pytest.raises(CacheKeyValidationError):
            validate_cache_key("invalid_key_without_schema")

        with pytest.raises(CacheKeyValidationError):
            validate_cache_key("as:dev:only_three_parts")

    def test_invalid_domain_characters_rejected(self):
        with pytest.raises(CacheKeyValidationError):
            build_tenant_cache_key("invalid domain!", "item_1")

        with pytest.raises(CacheKeyValidationError):
            build_tenant_cache_key("", "item_1")

    def test_empty_identifier_rejected(self):
        with pytest.raises(CacheKeyValidationError):
            build_tenant_cache_key("academics", "")

    def test_invalidation_pattern_builder(self):
        assert (
            build_invalidation_pattern(domain="academics", tenant_id=10, environment="prod")
            == "as:prod:10:academics:*"
        )
        assert (
            build_invalidation_pattern(domain=None, tenant_id=10, environment="prod")
            == "as:prod:10:*"
        )
        assert (
            build_invalidation_pattern(domain="system", tenant_id=None, environment="prod")
            == "as:prod:global:system:*"
        )


class TestTTLConventions(SimpleTestCase):
    """Verify standardized TTL constants."""

    def test_ttl_values(self):
        assert TTL_VERY_SHORT == 60
        assert TTL_SHORT == 300
        assert TTL_MEDIUM == 1800
        assert TTL_STANDARD == 3600
        assert TTL_LONG == 86400
        assert TTL_VERY_LONG == 604800


class TestSensitiveDataProtection(SimpleTestCase):
    """Verify ironclad protection against caching credentials, OTPs, PINs, or private files."""

    def test_forbidden_domain_rejected(self):
        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("passwords", "user_123")

        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("otps", "phone_01711")

        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("credentials", "api_key")

        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("private_documents", "doc_99")

    def test_forbidden_key_fragment_rejected(self):
        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("users", "user_password_hash")

        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("users", "plain_pin_1234")

        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("auth", "otp_code_999")

    def test_auth_domain_security_counters_allowed(self):
        # Rate limit / lockout counters are allowed under 'auth' domain
        key_lockout = build_tenant_cache_key("auth", "lockout:01711000000", tenant_id=None)
        assert key_lockout.startswith("as:")
        assert ":auth:lockout:01711000000" in key_lockout

        key_attempts = build_tenant_cache_key("auth", "attempts:01711000000", tenant_id=None)
        assert ":auth:attempts:01711000000" in key_attempts

    def test_auth_domain_arbitrary_key_rejected(self):
        with pytest.raises(SensitiveDataCacheError):
            build_tenant_cache_key("auth", "unapproved_user_token")

    def test_sensitive_payload_rejected(self):
        key = build_tenant_cache_key("academic", "class_schedule", tenant_id=1)

        # Dictionary with prohibited sensitive key
        with pytest.raises(SensitiveDataCacheError):
            cache_service.set(key, {"schedule": "Mon 9am", "pin": "1234"})

        with pytest.raises(SensitiveDataCacheError):
            cache_service.set(key, {"token": "secret_access_token"})

        with pytest.raises(SensitiveDataCacheError):
            cache_service.set(key, {"otp": "54321"})

    def test_large_binary_payload_rejected(self):
        key = build_tenant_cache_key("academic", "notes", tenant_id=1)
        large_bytes = b"0" * 2048
        with pytest.raises(SensitiveDataCacheError):
            cache_service.set(key, large_bytes)


class TestCacheOperationsAndIsolation(SimpleTestCase):
    """Verify multi-tenant isolation, CRUD operations, and invalidation."""

    def setUp(self):
        clear_current_tenant()
        cache_service.metrics.reset()

    def test_set_get_delete_cycle(self):
        key = build_tenant_cache_key("academic", "period_list", tenant_id=101)
        assert cache_service.set(key, ["P1", "P2", "P3"], timeout=60) is True
        assert cache_service.get(key) == ["P1", "P2", "P3"]

        assert cache_service.exists(key) is True
        assert cache_service.touch(key, timeout=120) is True

        assert cache_service.delete(key) is True
        assert cache_service.get(key) is None
        assert cache_service.exists(key) is False

    def test_tenant_isolation(self):
        key_t1 = build_tenant_cache_key("academic", "config", tenant_id=1)
        key_t2 = build_tenant_cache_key("academic", "config", tenant_id=2)

        cache_service.set(key_t1, {"name": "Tenant 1 Config"})
        cache_service.set(key_t2, {"name": "Tenant 2 Config"})

        assert cache_service.get(key_t1) == {"name": "Tenant 1 Config"}
        assert cache_service.get(key_t2) == {"name": "Tenant 2 Config"}

        # Invalidate tenant 1
        deleted = cache_service.invalidate_tenant(1)
        assert deleted >= 1

        assert cache_service.get(key_t1) is None
        assert cache_service.get(key_t2) == {"name": "Tenant 2 Config"}

    def test_domain_invalidation(self):
        k_acad1 = build_tenant_cache_key("academic", "item1", tenant_id=5)
        k_acad2 = build_tenant_cache_key("academic", "item2", tenant_id=5)
        k_student = build_tenant_cache_key("students", "item1", tenant_id=5)

        cache_service.set(k_acad1, "v1")
        cache_service.set(k_acad2, "v2")
        cache_service.set(k_student, "v3")

        # Invalidate only 'academic' domain for tenant 5
        deleted = cache_service.invalidate_domain("academic", tenant_id=5)
        assert deleted == 2

        assert cache_service.get(k_acad1) is None
        assert cache_service.get(k_acad2) is None
        assert cache_service.get(k_student) == "v3"

    def test_get_or_set_evaluates_callable_on_miss(self):
        key = build_tenant_cache_key("reports", "summary_2026", tenant_id=12)
        call_count = 0

        def compute_summary():
            nonlocal call_count
            call_count += 1
            return {"total_students": 500}

        val1 = cache_service.get_or_set(key, compute_summary, timeout=60)
        assert val1 == {"total_students": 500}
        assert call_count == 1

        # Second call hits cache, callable not executed
        val2 = cache_service.get_or_set(key, compute_summary, timeout=60)
        assert val2 == {"total_students": 500}
        assert call_count == 1

    def test_batch_operations(self):
        k1 = build_tenant_cache_key("system", "opt1", tenant_id=None)
        k2 = build_tenant_cache_key("system", "opt2", tenant_id=None)

        assert cache_service.set_many({k1: "val1", k2: "val2"}, timeout=60) is True
        res = cache_service.get_many([k1, k2])
        assert res.get(k1) == "val1"
        assert res.get(k2) == "val2"

        assert cache_service.delete_many([k1, k2]) is True
        assert cache_service.get(k1) is None


class TestSafeDegradation(SimpleTestCase):
    """Verify that Redis outages degrade safely and do not fail database operations or HTTP requests."""

    def setUp(self):
        clear_current_tenant()
        cache_service.metrics.reset()

    def test_get_handles_redis_outage(self):
        key = build_tenant_cache_key("academic", "terms", tenant_id=1)
        with mock.patch.object(
            cache_service._backend, "get", side_effect=ConnectionError("Redis 127.0.0.1:6380 down")
        ):
            val = cache_service.get(key, default="fallback_value")
            assert val == "fallback_value"
            assert cache_service.metrics.get_stats()["outages"] == 1

    def test_set_handles_redis_outage(self):
        key = build_tenant_cache_key("academic", "terms", tenant_id=1)
        with mock.patch.object(
            cache_service._backend, "set", side_effect=ConnectionError("Connection refused")
        ):
            success = cache_service.set(key, "data", timeout=60)
            assert success is False
            assert cache_service.metrics.get_stats()["outages"] == 1

    def test_delete_handles_redis_outage(self):
        key = build_tenant_cache_key("academic", "terms", tenant_id=1)
        with mock.patch.object(
            cache_service._backend, "delete", side_effect=TimeoutError("Connection timed out")
        ):
            success = cache_service.delete(key)
            assert success is False
            assert cache_service.metrics.get_stats()["outages"] == 1

    def test_get_or_set_computes_value_during_outage(self):
        key = build_tenant_cache_key("academic", "attendance_stats", tenant_id=1)
        with mock.patch.object(
            cache_service._backend, "get", side_effect=ConnectionError("Redis down")
        ):
            with mock.patch.object(
                cache_service._backend, "set", side_effect=ConnectionError("Redis down")
            ):
                # Fallback callable must execute cleanly and return result
                res = cache_service.get_or_set(key, lambda: {"computed": True}, timeout=60)
                assert res == {"computed": True}

    def test_invalidate_pattern_handles_outage(self):
        with mock.patch.object(
            cache_service._backend, "make_key", side_effect=ConnectionError("Redis down")
        ):
            deleted = cache_service.invalidate_pattern("as:dev:10:*")
            assert deleted == 0
            assert cache_service.metrics.get_stats()["outages"] == 1


class TestCacheDecorators(SimpleTestCase):
    """Test @cached_result and @cached_tenant_response decorators."""

    def setUp(self):
        clear_current_tenant()
        cache_service.metrics.reset()

    def test_cached_result_decorator(self):
        computation_count = 0

        @cached_result(domain="calculations", timeout=60)
        def expensive_calculation(x, y):
            nonlocal computation_count
            computation_count += 1
            return x + y

        with tenant_context(10):
            res1 = expensive_calculation(5, 10)
            assert res1 == 15
            assert computation_count == 1

            # Second call served from cache
            res2 = expensive_calculation(5, 10)
            assert res2 == 15
            assert computation_count == 1

        # Different tenant computes separately
        with tenant_context(20):
            res3 = expensive_calculation(5, 10)
            assert res3 == 15
            assert computation_count == 2

    def test_cached_tenant_response_decorator(self):
        class MockView(APIView):
            call_count = 0

            @cached_tenant_response(timeout=60, domain="views")
            def get(self, request):
                self.call_count += 1
                return Response({"items": [1, 2, 3], "call_count": self.call_count})

        factory = RequestFactory()
        view = MockView()

        with tenant_context(100):
            req1 = factory.get("/api/v1/items/?page=1")
            req1.query_params = {"page": "1"}
            resp1 = view.get(req1)
            assert resp1.status_code == 200
            assert resp1["X-Cache"] == "MISS"
            assert resp1.data["call_count"] == 1

            # Second request hits cache
            req2 = factory.get("/api/v1/items/?page=1")
            req2.query_params = {"page": "1"}
            resp2 = view.get(req2)
            assert resp2.status_code == 200
            assert resp2["X-Cache"] == "HIT"
            assert resp2.data["call_count"] == 1


class TestCacheHealthProbes(TestCase):
    """Test /health/cache and /health/ready endpoints under healthy and degraded scenarios."""

    def setUp(self):
        self.factory = RequestFactory()

    def test_cache_health_endpoint_healthy(self):
        req = self.factory.get("/health/cache/")
        resp = cache_health_check(req)
        assert resp.status_code == 200
        data = resp.content.decode()
        assert '"status": "healthy"' in data
        assert '"check": "cache"' in data

    def test_cache_health_endpoint_unhealthy_on_failure(self):
        req = self.factory.get("/health/cache/")
        with mock.patch.object(
            cache_service, "ping", return_value=(False, 15.0, "Connection refused")
        ):
            resp = cache_health_check(req)
            assert resp.status_code == 503
            data = resp.content.decode()
            assert '"status": "unhealthy"' in data

    def test_readiness_probe_includes_cache_healthy(self):
        req = self.factory.get("/health/ready/")
        resp = readiness_check(req)
        assert resp.status_code == 200
        data = resp.content.decode()
        assert '"database": "healthy"' in data
        assert '"cache": "healthy"' in data

    def test_readiness_probe_safe_degradation_when_cache_unreachable(self):
        req = self.factory.get("/health/ready/")
        with mock.patch.object(cache_service, "ping", return_value=(False, 25.0, "Redis down")):
            resp = readiness_check(req)
            # Crucial: Readiness probe returns 200 OK because database is healthy,
            # and reports cache as degraded, satisfying the safe degradation contract.
            assert resp.status_code == 200
            data = resp.content.decode()
            assert '"database": "healthy"' in data
            assert '"cache": "degraded"' in data


class TestModelLifecycleCacheSignals(TestCase):
    """Test automated cache invalidation on model changes."""

    def test_institution_change_triggers_invalidation(self):
        inst = Institution.objects.create(
            name="Test Grammar School",
            code="tgs-cache-test",
            institution_type=InstitutionType.SCHOOL,
        )

        # Populate cache
        k_inst = build_tenant_cache_key("academics", "info", tenant_id=inst.id)
        cache_service.set(k_inst, "cached_academic_info")
        assert cache_service.get(k_inst) == "cached_academic_info"

        # Signal execution on model change
        invalidate_tenant_cache_on_model_change(sender=Institution, instance=inst)

        # Cache must be invalidated
        assert cache_service.get(k_inst) is None
