"""Tests for environment configuration, secrets handling, and production validation."""

import importlib
import os
from unittest import mock

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase


class EnvironmentSettingsTests(SimpleTestCase):
    def test_development_settings_defaults(self):
        """Development settings provide safe local defaults."""
        with mock.patch.dict(os.environ, {}, clear=True):
            import config.settings.development as dev_settings

            importlib.reload(dev_settings)

            self.assertTrue(dev_settings.DEBUG)
            self.assertIn("localhost", dev_settings.ALLOWED_HOSTS)
            self.assertTrue(dev_settings.CORS_ALLOW_ALL_ORIGINS)
            self.assertTrue(dev_settings.SECRET_KEY.startswith("django-insecure-"))

    def test_production_rejects_debug_true(self):
        """Production settings reject DJANGO_DEBUG=True."""
        env_vars = {
            "DJANGO_DEBUG": "True",
            "DJANGO_SECRET_KEY": "a" * 50,
            "DJANGO_ALLOWED_HOSTS": "school.example.com",
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("DJANGO_DEBUG must be False", str(ctx.exception))

    def test_production_rejects_missing_secret_key(self):
        """Production settings require DJANGO_SECRET_KEY."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_ALLOWED_HOSTS": "school.example.com",
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("DJANGO_SECRET_KEY", str(ctx.exception))

    def test_production_rejects_insecure_default_secret_key(self):
        """Production settings reject default insecure secret keys."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "django-insecure-" + ("x" * 40),
            "DJANGO_ALLOWED_HOSTS": "school.example.com",
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("must be a secure, non-default key", str(ctx.exception))

    def test_production_rejects_short_secret_key(self):
        """Production settings require secret key of at least 50 chars."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "too-short-secret-key",
            "DJANGO_ALLOWED_HOSTS": "school.example.com",
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("at least 50 characters", str(ctx.exception))

    def test_production_rejects_missing_allowed_hosts(self):
        """Production settings require non-empty DJANGO_ALLOWED_HOSTS."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "a" * 50,
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("DJANGO_ALLOWED_HOSTS", str(ctx.exception))

    def test_production_rejects_wildcard_allowed_hosts(self):
        """Production settings reject wildcard '*' in DJANGO_ALLOWED_HOSTS."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "a" * 50,
            "DJANGO_ALLOWED_HOSTS": "school.example.com,*",
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("cannot contain wildcard '*'", str(ctx.exception))

    def test_production_rejects_missing_database_url(self):
        """Production settings require DATABASE_URL."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "a" * 50,
            "DJANGO_ALLOWED_HOSTS": "school.example.com",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("DATABASE_URL", str(ctx.exception))

    def test_production_rejects_sqlite_database_url(self):
        """Production settings reject SQLite in DATABASE_URL."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "a" * 50,
            "DJANGO_ALLOWED_HOSTS": "school.example.com",
            "DATABASE_URL": "sqlite:///production.db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("cannot use SQLite", str(ctx.exception))

    def test_production_rejects_missing_redis_broker_url(self):
        """Production settings require REDIS_BROKER_URL."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "a" * 50,
            "DJANGO_ALLOWED_HOSTS": "school.example.com",
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            with self.assertRaises(ImproperlyConfigured) as ctx:
                import config.settings.production as prod_settings

                importlib.reload(prod_settings)
            self.assertIn("REDIS_BROKER_URL", str(ctx.exception))

    def test_production_accepts_valid_configuration(self):
        """Production settings initialize properly with valid configuration and security headers."""
        env_vars = {
            "DJANGO_DEBUG": "False",
            "DJANGO_SECRET_KEY": "a" * 50,
            "DJANGO_ALLOWED_HOSTS": "school.example.com,api.school.example.com",
            "DATABASE_URL": "postgres://user:pass@db:5432/production_db",
            "REDIS_BROKER_URL": "redis://broker:6379/0",
            "STORAGE_BACKEND_TYPE": "local",
        }
        with mock.patch.dict(os.environ, env_vars, clear=True):
            import config.settings.production as prod_settings

            importlib.reload(prod_settings)

            self.assertFalse(prod_settings.DEBUG)
            self.assertEqual(prod_settings.SECRET_KEY, "a" * 50)
            self.assertEqual(
                prod_settings.ALLOWED_HOSTS,
                ["school.example.com", "api.school.example.com"],
            )
            self.assertIn(
                "django.db.backends.postgresql", prod_settings.DATABASES["default"]["ENGINE"]
            )
            self.assertTrue(prod_settings.SECURE_SSL_REDIRECT)
            self.assertTrue(prod_settings.SESSION_COOKIE_SECURE)
            self.assertTrue(prod_settings.CSRF_COOKIE_SECURE)
            self.assertEqual(prod_settings.SECURE_HSTS_SECONDS, 31536000)
            self.assertTrue(prod_settings.SECURE_HSTS_INCLUDE_SUBDOMAINS)
            self.assertTrue(prod_settings.SECURE_HSTS_PRELOAD)
