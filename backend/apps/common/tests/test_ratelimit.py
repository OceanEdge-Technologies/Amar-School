"""Comprehensive test suite for API Rate Limiting and Abuse-Protection Service (D14, OCE-76)."""

import unittest.mock as mock

import pytest
from django.test import RequestFactory, SimpleTestCase
from rest_framework import status

from apps.common.cache import cache_service
from apps.common.ratelimit import (
    FileUploadRateThrottle,
    LoginRateThrottle,
    RateLimitExceededError,
    ScopedAbuseThrottle,
    build_rate_limit_key,
    get_client_ip,
    parse_rate,
    rate_limit,
    rate_limiter,
)
from apps.institutions.context import clear_current_tenant


class TestRateLimitUtils(SimpleTestCase):
    """Test utility functions for rate parsing, IP resolution, and D14 key construction."""

    def test_parse_rate_valid(self):
        assert parse_rate("5/m") == (5, 60)
        assert parse_rate("3/15m") == (3, 900)
        assert parse_rate("10/s") == (10, 1)
        assert parse_rate("100/h") == (100, 3600)
        assert parse_rate("1000/d") == (1000, 86400)

    def test_parse_rate_invalid(self):
        with pytest.raises(ValueError):
            parse_rate("invalid_rate")

        with pytest.raises(ValueError):
            parse_rate("5/minute_typo")

    def test_get_client_ip(self):
        factory = RequestFactory()

        # REMOTE_ADDR only
        req1 = factory.get("/test", REMOTE_ADDR="192.168.1.100")
        assert get_client_ip(req1) == "192.168.1.100"

        # HTTP_X_FORWARDED_FOR present
        req2 = factory.get(
            "/test",
            HTTP_X_FORWARDED_FOR="203.0.113.195, 70.41.3.18, 150.172.238.178",
            REMOTE_ADDR="10.0.0.1",
        )
        assert get_client_ip(req2) == "203.0.113.195"

    def test_build_rate_limit_key_adheres_to_d14(self):
        key = build_rate_limit_key("login", "ip:127.0.0.1", tenant_id=12)
        assert key.startswith("as:")
        assert ":12:auth:throttle:login:ip:127.0.0.1" in key

        global_key = build_rate_limit_key("otp", "phone:01711000000", tenant_id=None)
        assert ":global:auth:throttle:otp:phone:01711000000" in global_key


class TestRateLimiterEngine(SimpleTestCase):
    """Test central RateLimiter engine operations, window expiry, and tenant isolation."""

    def setUp(self):
        clear_current_tenant()
        cache_service.metrics.reset()

    def test_rate_limit_allowed_under_threshold(self):
        ident = "test_user_under_limit"
        scope = "login"

        # Limit: 3 requests per 60 seconds
        res1 = rate_limiter.check_rate_limit(scope, ident, limit=3, window=60)
        assert res1.allowed is True
        assert res1.current == 1
        assert res1.remaining == 2

        res2 = rate_limiter.check_rate_limit(scope, ident, limit=3, window=60)
        assert res2.allowed is True
        assert res2.current == 2
        assert res2.remaining == 1

        res3 = rate_limiter.check_rate_limit(scope, ident, limit=3, window=60)
        assert res3.allowed is True
        assert res3.current == 3
        assert res3.remaining == 0

        # 4th request exceeds limit
        res4 = rate_limiter.check_rate_limit(scope, ident, limit=3, window=60)
        assert res4.allowed is False
        assert res4.remaining == 0
        assert res4.retry_after > 0

    def test_rate_limit_reset(self):
        ident = "test_user_reset"
        scope = "login"

        rate_limiter.check_rate_limit(scope, ident, limit=1, window=60)
        # Blocked
        assert rate_limiter.is_rate_limited(scope, ident, rate="1/m") is True

        # Reset
        rate_limiter.reset(scope, ident)

        # Allowed again
        assert rate_limiter.is_rate_limited(scope, ident, rate="1/m") is False

    def test_multi_tenant_isolation(self):
        ident = "common_ip_192.168.1.1"
        scope = "upload"

        # Tenant 100 exceeds rate limit (limit: 2)
        rate_limiter.check_rate_limit(scope, ident, limit=2, window=60, tenant_id=100)
        rate_limiter.check_rate_limit(scope, ident, limit=2, window=60, tenant_id=100)
        blocked_t1 = rate_limiter.check_rate_limit(scope, ident, limit=2, window=60, tenant_id=100)
        assert blocked_t1.allowed is False

        # Tenant 200 with the exact same identifier remains completely unthrottled
        allowed_t2 = rate_limiter.check_rate_limit(scope, ident, limit=2, window=60, tenant_id=200)
        assert allowed_t2.allowed is True
        assert allowed_t2.current == 1

    def test_multi_scope_isolation(self):
        ident = "user_42"

        # Scope 'login' hits limit
        rate_limiter.check_rate_limit("login", ident, limit=1, window=60)
        assert rate_limiter.is_rate_limited("login", ident, rate="1/m") is True

        # Scope 'upload' for same user is independent and allowed
        assert rate_limiter.is_rate_limited("upload", ident, rate="1/m") is False

    def test_account_existence_privacy(self):
        """Unregistered and registered identifiers experience identical rate limiting metadata (PRD SEC-006)."""
        registered_phone = "01711000001"
        unregistered_phone = "01711999999"

        res_reg = rate_limiter.enforce_rate_limit("login", registered_phone, rate="2/m")
        res_unreg = rate_limiter.enforce_rate_limit("login", unregistered_phone, rate="2/m")

        assert res_reg.allowed is True
        assert res_unreg.allowed is True

        # Second request
        rate_limiter.enforce_rate_limit("login", registered_phone, rate="2/m")
        rate_limiter.enforce_rate_limit("login", unregistered_phone, rate="2/m")

        # Third request exceeds for both
        with pytest.raises(RateLimitExceededError) as exc_reg:
            rate_limiter.enforce_rate_limit("login", registered_phone, rate="2/m")

        with pytest.raises(RateLimitExceededError) as exc_unreg:
            rate_limiter.enforce_rate_limit("login", unregistered_phone, rate="2/m")

        assert exc_reg.value.status_code == status.HTTP_429_TOO_MANY_REQUESTS
        assert exc_unreg.value.status_code == status.HTTP_429_TOO_MANY_REQUESTS
        assert str(exc_reg.value.detail) == str(exc_unreg.value.detail)
        assert exc_reg.value.retry_after == exc_unreg.value.retry_after


class TestSafeDegradation(SimpleTestCase):
    """Verify that Redis outages degrade gracefully without crashing the application."""

    def test_rate_limiter_falls_back_in_process_on_cache_outage(self):
        ident = "outage_test_client"
        scope = "login"

        with mock.patch.object(
            cache_service, "get", side_effect=ConnectionError("Redis 127.0.0.1:6380 down")
        ):
            with mock.patch.object(cache_service, "set", side_effect=ConnectionError("Redis down")):
                # In-process fallback allows requests up to limit
                res1 = rate_limiter.check_rate_limit(scope, ident, limit=2, window=60)
                assert res1.allowed is True
                assert res1.current == 1

                res2 = rate_limiter.check_rate_limit(scope, ident, limit=2, window=60)
                assert res2.allowed is True
                assert res2.current == 2

                # In-process fallback throttles upon exceeding limit without crashing
                res3 = rate_limiter.check_rate_limit(scope, ident, limit=2, window=60)
                assert res3.allowed is False
                assert res3.retry_after > 0


class TestDRFThrottleClasses(SimpleTestCase):
    """Test DRF throttle class implementations and header generation."""

    def setUp(self):
        self.factory = RequestFactory()

    def test_login_rate_throttle_blocks_burst_abuse(self):
        throttle = LoginRateThrottle()
        throttle.rate = "3/m"

        req = self.factory.post(
            "/api/v1/auth/login/",
            {"phone_number": "01711000000", "pin": "1234"},
            format="json",
            REMOTE_ADDR="198.51.100.1",
        )
        req.data = {"phone_number": "01711000000", "pin": "1234"}
        req.user = None

        class DummyView:
            pass

        view = DummyView()

        assert throttle.allow_request(req, view) is True
        assert throttle.allow_request(req, view) is True
        assert throttle.allow_request(req, view) is True

        # 4th request throttled
        assert throttle.allow_request(req, view) is False
        assert throttle.wait() is not None
        assert throttle.wait() > 0

    def test_file_upload_rate_throttle(self):
        throttle = FileUploadRateThrottle()
        throttle.rate = "2/m"

        req = self.factory.post("/api/v1/files/upload/", REMOTE_ADDR="198.51.100.2")
        req.user = None

        class DummyUploadView:
            pass

        view = DummyUploadView()

        assert throttle.allow_request(req, view) is True
        assert throttle.allow_request(req, view) is True
        assert throttle.allow_request(req, view) is False
        assert throttle.wait() > 0

    def test_scoped_abuse_throttle(self):
        throttle = ScopedAbuseThrottle()

        class DummyScopedView:
            throttle_scope = "bulk_import"

        view = DummyScopedView()
        req = self.factory.post("/api/v1/import/", REMOTE_ADDR="198.51.100.3")
        req.user = None

        assert throttle.allow_request(req, view) is True
        assert throttle.scope == "bulk_import"


class TestRateLimitDecorator(SimpleTestCase):
    """Test @rate_limit decorator on functions and APIViews."""

    def test_decorator_enforces_limit_on_function(self):
        call_count = 0

        @rate_limit(rate="2/m", scope="unit_fn", key="ip")
        def sample_action(request):
            nonlocal call_count
            call_count += 1
            return "success"

        factory = RequestFactory()
        req = factory.get("/action/", REMOTE_ADDR="192.0.2.1")

        assert sample_action(request=req) == "success"
        assert sample_action(request=req) == "success"

        # 3rd attempt is throttled and returns 429 Response
        resp = sample_action(request=req)
        assert resp.status_code == 429
        assert "Retry-After" in resp.headers
        assert resp.data["retry_after"] > 0
        assert call_count == 2
