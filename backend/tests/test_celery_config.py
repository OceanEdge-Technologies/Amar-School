"""Tests for Celery application configuration and task queue routing."""

from unittest import mock

from django.test import SimpleTestCase

from config.celery import app, debug_task


class CeleryConfigurationTests(SimpleTestCase):
    def test_celery_app_initialization(self):
        """Celery application is initialized with proper naming and namespace."""
        self.assertEqual(app.main, "amar_school")
        self.assertIsNotNone(app.conf.broker_url)

    def test_celery_task_routes_configured(self):
        """Task queues and routes are properly registered."""
        routes = app.conf.task_routes
        self.assertIn("apps.common.outbox.tasks.dispatch_outbox_message", routes)
        self.assertEqual(
            routes["apps.common.outbox.tasks.dispatch_outbox_message"]["queue"],
            "high_priority",
        )
        self.assertIn("apps.common.notifications.tasks.*", routes)
        self.assertEqual(routes["apps.common.notifications.tasks.*"]["queue"], "bulk")

    def test_celery_beat_schedule_configured(self):
        """Periodic beat scheduler registers the outbox sweeper."""
        schedule = app.conf.beat_schedule
        self.assertIn("sweep-pending-outbox-messages-every-minute", schedule)
        entry = schedule["sweep-pending-outbox-messages-every-minute"]
        self.assertEqual(entry["task"], "apps.common.outbox.tasks.sweep_pending_outbox_messages")
        self.assertEqual(entry["schedule"], 60.0)

    def test_debug_task_execution(self):
        """Smoke test verifying debug_task runs without errors."""
        with mock.patch("builtins.print") as mock_print:
            debug_task.apply()
            mock_print.assert_called_once()
