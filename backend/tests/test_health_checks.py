"""Tests for health check endpoints (liveness and readiness).

Validates D07, D09, and D10 specifications:
- Liveness (/health/live) reports process status without database calls.
- Readiness (/health/ready) reports dependency readiness (PostgreSQL).
- Health endpoints never expose credentials, database hostnames, or topology.
- Non-GET methods are rejected with 405 Method Not Allowed.
"""

from unittest import mock

from django.db import OperationalError
from django.test import Client, TestCase


class HealthCheckEndpointTests(TestCase):
    def setUp(self):
        self.client = Client()

    def test_liveness_check_returns_200_and_healthy(self):
        """GET /health/live returns HTTP 200 with healthy process status."""
        response = self.client.get("/health/live")

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "healthy")
        self.assertEqual(data["service"], "amar-school-backend")
        self.assertEqual(data["check"], "liveness")

    def test_api_v1_liveness_check_returns_200(self):
        """GET /api/v1/health/live also functions identically."""
        response = self.client.get("/api/v1/health/live")

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "healthy")

    def test_readiness_check_returns_200_when_database_healthy(self):
        """GET /health/ready returns HTTP 200 and dependencies status when DB is reachable."""
        response = self.client.get("/health/ready")

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "ready")
        self.assertEqual(data["service"], "amar-school-backend")
        self.assertEqual(data["dependencies"]["database"], "healthy")

    def test_readiness_check_returns_503_when_database_fails(self):
        """GET /health/ready returns HTTP 503 and unavailable when database connection fails."""
        with mock.patch(
            "django.db.backends.base.base.BaseDatabaseWrapper.ensure_connection"
        ) as mock_conn:
            mock_conn.side_effect = OperationalError("connection refused")
            response = self.client.get("/health/ready")

        self.assertEqual(response.status_code, 503)
        data = response.json()
        self.assertEqual(data["status"], "unhealthy")
        self.assertEqual(data["dependencies"]["database"], "unavailable")

    def test_health_checks_do_not_expose_credentials_or_topology(self):
        """Health endpoints must not leak credentials, hostnames, passwords, or stack traces."""
        with mock.patch(
            "django.db.backends.base.base.BaseDatabaseWrapper.ensure_connection"
        ) as mock_conn:
            mock_conn.side_effect = OperationalError(
                "connection to server at 'db.internal.production:5432' failed: FATAL: password authentication failed"
            )
            response = self.client.get("/health/ready")

        content = response.content.decode("utf-8")
        self.assertNotIn("password", content.lower())
        self.assertNotIn("db.internal", content)
        self.assertNotIn("5432", content)
        self.assertNotIn("FATAL", content)

    def test_health_endpoints_reject_non_get_methods(self):
        """Health endpoints only allow GET requests, returning 405 for other methods."""
        for path in ["/health/live", "/health/ready"]:
            post_resp = self.client.post(path)
            self.assertEqual(post_resp.status_code, 405)

            delete_resp = self.client.delete(path)
            self.assertEqual(delete_resp.status_code, 405)

    def test_health_endpoints_set_never_cache_headers(self):
        """Health endpoints must set Cache-Control headers preventing caching."""
        response = self.client.get("/health/live")
        cache_control = response.headers.get("Cache-Control", "")
        self.assertIn("no-cache", cache_control)
        self.assertIn("no-store", cache_control)

    def test_cache_health_check_returns_200_and_healthy(self):
        """GET /health/cache returns HTTP 200 with healthy cache status and latency."""
        response = self.client.get("/health/cache")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "healthy")
        self.assertEqual(data["check"], "cache")
        self.assertIn("latency_ms", data)
        self.assertIn("metrics", data)

    def test_api_v1_cache_health_check_returns_200(self):
        """GET /api/v1/health/cache returns HTTP 200."""
        response = self.client.get("/api/v1/health/cache")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "healthy")
