"""Tests for structured logging, sensitive data filtering, and request tracing."""

import json
import logging

from django.test import Client, SimpleTestCase

from apps.api.logging import (
    JSONFormatter,
    RequestIDFilter,
    SensitiveDataFilter,
    set_current_request_id,
)


class SensitiveDataFilterTests(SimpleTestCase):
    def setUp(self):
        self.filter = SensitiveDataFilter()

    def test_filter_redacts_password_and_secret_in_message(self):
        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="User login with password='SuperSecretPassword123' failed",
            args=(),
            exc_info=None,
        )
        self.filter.filter(record)
        self.assertNotIn("SuperSecretPassword123", record.msg)
        self.assertIn("password=[REDACTED]", record.msg)

    def test_filter_redacts_bearer_token(self):
        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="Authorization header received: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.xyz",
            args=(),
            exc_info=None,
        )
        self.filter.filter(record)
        self.assertNotIn("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9", record.msg)
        self.assertIn("Bearer [REDACTED]", record.msg)

    def test_filter_redacts_database_url_credentials(self):
        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="Connecting to postgres://amar_user:super_secret_db_pass@db.internal:5432/amar_school",
            args=(),
            exc_info=None,
        )
        self.filter.filter(record)
        self.assertNotIn("super_secret_db_pass", record.msg)
        self.assertIn("postgres://amar_user:[REDACTED]@db.internal", record.msg)

    def test_filter_redacts_sensitive_dict_and_tuple_args(self):
        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="Payload summary",
            args={"password": "raw_password_123", "token": "abc_xyz", "user": "normal_user"},
            exc_info=None,
        )
        self.filter.filter(record)
        self.assertEqual(record.args["password"], "[REDACTED]")
        self.assertEqual(record.args["token"], "[REDACTED]")
        self.assertEqual(record.args["user"], "normal_user")


class RequestIDFilterTests(SimpleTestCase):
    def test_request_id_filter_injects_contextual_id(self):
        set_current_request_id("req-uuid-test-12345")
        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="Message",
            args=(),
            exc_info=None,
        )
        RequestIDFilter().filter(record)
        self.assertEqual(record.request_id, "req-uuid-test-12345")


class JSONFormatterTests(SimpleTestCase):
    def test_json_formatter_produces_valid_json_with_expected_fields(self):
        formatter = JSONFormatter()
        record = logging.LogRecord(
            name="apps.api",
            level=logging.WARNING,
            pathname=__file__,
            lineno=1,
            msg="Test warning message",
            args=(),
            exc_info=None,
        )
        record.request_id = "req-123"

        formatted = formatter.format(record)
        parsed = json.loads(formatted)

        self.assertEqual(parsed["level"], "WARNING")
        self.assertEqual(parsed["logger"], "apps.api")
        self.assertEqual(parsed["message"], "Test warning message")
        self.assertEqual(parsed["request_id"], "req-123")
        self.assertIn("timestamp", parsed)


class RequestIDMiddlewareTests(SimpleTestCase):
    def setUp(self):
        self.client = Client()

    def test_middleware_attaches_request_id_header(self):
        response = self.client.get("/api/v1/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("X-Request-ID", response.headers)
        self.assertTrue(len(response.headers["X-Request-ID"]) > 0)

    def test_middleware_preserves_valid_client_request_id(self):
        custom_id = "trace-client-id-98765"
        response = self.client.get("/api/v1/", HTTP_X_REQUEST_ID=custom_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["X-Request-ID"], custom_id)
