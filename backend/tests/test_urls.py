"""Smoke tests for URL routing and HTTP error handling."""

from django.test import SimpleTestCase
from django.urls import resolve, reverse


class UrlRoutingSmokeTests(SimpleTestCase):
    def test_v1_root_url_resolves(self):
        """Verify /api/v1/ resolves to the correct view."""
        resolver = resolve("/api/v1/")
        self.assertEqual(resolver.view_name, "v1:root")

    def test_v1_root_url_reverse(self):
        """Verify v1:root reverse matches expected path."""
        self.assertEqual(reverse("v1:root"), "/api/v1/")

    def test_unknown_url_returns_404(self):
        """Verify non-existent URLs return HTTP 404."""
        response = self.client.get("/nonexistent-endpoint/")
        self.assertEqual(response.status_code, 404)

    def test_unknown_api_version_returns_404(self):
        """Verify unversioned or invalid API namespaces return HTTP 404."""
        response = self.client.get("/api/v2/")
        self.assertEqual(response.status_code, 404)

    def test_v1_common_endpoints_resolve(self):
        """Verify new common endpoints resolve correctly."""
        self.assertEqual(reverse("v1:dev-messages"), "/api/v1/dev/messages/")
        self.assertEqual(reverse("v1:dev-ai"), "/api/v1/dev/ai/")
        self.assertEqual(
            reverse("v1:private-media-download", kwargs={"file_path": "test.pdf"}),
            "/api/v1/media/private/test.pdf",
        )
        self.assertEqual(reverse("health-cache"), "/health/cache")
        self.assertEqual(reverse("v1:health-cache"), "/api/v1/health/cache")
