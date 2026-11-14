"""Tests for PostgreSQL database connectivity and check_db management command."""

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
