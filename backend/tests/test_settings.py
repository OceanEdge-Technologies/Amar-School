"""Tests for baseline Django configuration."""

from django.conf import settings
from django.test import TestCase


class SettingsConfigurationTests(TestCase):
    def test_timezone_is_asia_dhaka(self):
        """BR-023: Use Asia/Dhaka as default timezone."""
        self.assertEqual(settings.TIME_ZONE, "Asia/Dhaka")

    def test_use_tz_is_enabled(self):
        self.assertTrue(settings.USE_TZ)

    def test_rest_framework_configured(self):
        self.assertIn("rest_framework", settings.INSTALLED_APPS)
        self.assertIn("DEFAULT_RENDERER_CLASSES", settings.REST_FRAMEWORK)

    def test_installed_apps_contains_api_app(self):
        self.assertIn("apps.api.apps.ApiConfig", settings.INSTALLED_APPS)
