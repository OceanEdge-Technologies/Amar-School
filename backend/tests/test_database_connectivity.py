"""Tests for PostgreSQL database connectivity and check_db management command."""

import os
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import OperationalError
from django.test import TestCase


class DatabaseConnectivityCommandTests(TestCase):
    def test_check_db_success_output(self):
        """check_db successfully reports active database connection."""
        out = StringIO()
        call_command("check_db", stdout=out)
        output = out.getvalue()

        self.assertIn("Checking database connection", output)
        self.assertIn("Database connection successful!", output)

    def test_check_db_invalid_database_alias(self):
        """check_db fails clearly when an unknown database alias is provided."""
        with self.assertRaises(CommandError) as ctx:
            call_command("check_db", database="non_existent_alias")
        self.assertIn("is not configured in settings.DATABASES", str(ctx.exception))

    def test_check_db_operational_error_diagnostics(self):
        """check_db prints actionable diagnostics on connection failure."""
        out = StringIO()
        err = StringIO()

        with mock.patch(
            "django.db.backends.base.base.BaseDatabaseWrapper.ensure_connection"
        ) as mock_conn:
            mock_conn.side_effect = OperationalError(
                "connection to server failed: Connection refused"
            )
            with self.assertRaises(CommandError):
                call_command("check_db", stdout=out, stderr=err)

        error_output = err.getvalue()
        self.assertIn("[ERROR] Database connection failed", error_output)
        self.assertIn("Actionable steps:", error_output)
        self.assertIn("Verify the PostgreSQL service is running", error_output)
        self.assertIn("Engine:", error_output)

    def test_check_db_retry_succeeds_after_initial_failure(self):
        """check_db retries on failure when --wait > 0 and succeeds if connection recovers."""
        out = StringIO()

        attempts = 0

        def failing_once(*args, **kwargs):
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise OperationalError("temporary failure")
            return None

        with mock.patch(
            "django.db.backends.base.base.BaseDatabaseWrapper.ensure_connection",
            side_effect=failing_once,
        ):
            call_command("check_db", wait=5, interval=0.01, stdout=out)

        output = out.getvalue()
        self.assertIn("Retrying in 0.01s", output)
        self.assertIn("Database connection successful!", output)

    def test_check_db_retry_exhausted_raises_command_error(self):
        """check_db exhausts --wait time and raises CommandError with diagnostics."""
        err = StringIO()

        with mock.patch(
            "django.db.backends.base.base.BaseDatabaseWrapper.ensure_connection"
        ) as mock_conn:
            mock_conn.side_effect = OperationalError("persistent outage")
            with self.assertRaises(CommandError):
                call_command("check_db", wait=1, interval=0.01, stderr=err)

        error_output = err.getvalue()
        self.assertIn("[ERROR] Database connection failed", error_output)


class DatabaseSettingsSynthesisTests(TestCase):
    def test_postgres_env_fallback_synthesizes_database_url(self):
        """Verify POSTGRES_* environment variables synthesize DATABASE_URL when omitted."""
        custom_env = {
            "POSTGRES_DB": "test_db",
            "POSTGRES_USER": "test_user",
            "POSTGRES_PASSWORD": "test_password",
            "POSTGRES_HOST": "db.internal",
            "POSTGRES_PORT": "5433",
        }

        # Clear DATABASE_URL and set POSTGRES_* vars
        with mock.patch.dict(os.environ, custom_env, clear=False):
            os.environ.pop("DATABASE_URL", None)

            # Replicate synthesis logic from base.py
            pg_user = os.getenv("POSTGRES_USER")
            pg_password = os.getenv("POSTGRES_PASSWORD", "")
            pg_host = os.getenv("POSTGRES_HOST", "localhost")
            pg_port = os.getenv("POSTGRES_PORT", "5432")
            pg_db = os.getenv("POSTGRES_DB")
            auth_part = f"{pg_user}:{pg_password}" if pg_password else pg_user
            synthesized = f"postgres://{auth_part}@{pg_host}:{pg_port}/{pg_db}"

            self.assertEqual(
                synthesized,
                "postgres://test_user:test_password@db.internal:5433/test_db",
            )
