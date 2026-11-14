"""Tests for transactional outbox pattern, handlers, Celery task dispatch, and sweeper."""

from datetime import timedelta
from unittest import mock

from django.test import TestCase
from django.utils import timezone

from apps.common.outbox.dispatcher import (
    get_outbox_handler,
    publish_outbox_event,
    register_outbox_handler,
)
from apps.common.outbox.models import OutboxMessage, OutboxStatus
from apps.common.outbox.tasks import (
    dispatch_outbox_message,
    sweep_pending_outbox_messages,
)


class OutboxPatternTests(TestCase):
    def setUp(self):
        self.institution_id = 42

    def test_publish_outbox_event_persists_in_db(self):
        """Outbox message is persisted atomically in the DB with PENDING status."""
        msg = publish_outbox_event(
            institution_id=self.institution_id,
            event_type="test.event.created",
            payload={"student_id": 99, "action": "ENROLLED"},
        )
        self.assertIsNotNone(msg.id)
        self.assertEqual(msg.institution_id, self.institution_id)
        self.assertEqual(msg.status, OutboxStatus.PENDING)
        self.assertEqual(msg.payload["student_id"], 99)

    def test_register_and_dispatch_successful_outbox_event(self):
        """Registered handler processes the outbox event and marks status as DELIVERED."""
        handled_calls = []

        @register_outbox_handler("test.sms.dispatched")
        def sample_handler(outbox_msg):
            handled_calls.append(outbox_msg.payload)

        self.assertEqual(get_outbox_handler("test.sms.dispatched"), sample_handler)

        msg = publish_outbox_event(
            institution_id=self.institution_id,
            event_type="test.sms.dispatched",
            payload={"phone": "01711000000", "body": "স্বাগতম"},
        )

        # Execute dispatch task directly
        dispatch_outbox_message(str(msg.id))

        msg.refresh_from_db()
        self.assertEqual(msg.status, OutboxStatus.DELIVERED)
        self.assertIsNotNone(msg.processed_at)
        self.assertIsNone(msg.error_message)
        self.assertEqual(len(handled_calls), 1)
        self.assertEqual(handled_calls[0]["phone"], "01711000000")

    def test_dispatch_missing_handler_marks_failed(self):
        """Message with unregistered event_type is safely marked FAILED with error message."""
        msg = publish_outbox_event(
            institution_id=self.institution_id,
            event_type="unregistered.orphan.event",
            payload={},
        )

        dispatch_outbox_message(str(msg.id))

        msg.refresh_from_db()
        self.assertEqual(msg.status, OutboxStatus.FAILED)
        self.assertIn("No registered handler", msg.error_message)

    def test_dispatch_handler_exception_records_retry(self):
        """Handler exception records error and triggers retry."""

        @register_outbox_handler("test.failing.event")
        def failing_handler(outbox_msg):
            raise RuntimeError("Downstream gateway timeout")

        msg = publish_outbox_event(
            institution_id=self.institution_id,
            event_type="test.failing.event",
            payload={},
        )

        with mock.patch("apps.common.outbox.tasks.dispatch_outbox_message.retry") as mock_retry:
            mock_retry.side_effect = Exception("CeleryRetryTriggered")
            with self.assertRaises(Exception):
                dispatch_outbox_message(str(msg.id))

        msg.refresh_from_db()
        self.assertEqual(msg.retry_count, 1)
        self.assertIn("Downstream gateway timeout", msg.error_message)

    def test_idempotent_dispatch_skips_already_delivered(self):
        """Already delivered messages are not reprocessed."""
        msg = OutboxMessage.objects.create(
            institution_id=self.institution_id,
            event_type="test.already.delivered",
            payload={},
            idempotency_key="unique_key_1",
            status=OutboxStatus.DELIVERED,
            processed_at=timezone.now(),
        )

        with mock.patch("apps.common.outbox.tasks.get_outbox_handler") as mock_get_handler:
            dispatch_outbox_message(str(msg.id))
            mock_get_handler.assert_not_called()

    def test_sweep_pending_outbox_messages(self):
        """Periodic sweeper detects and enqueues unhandled pending messages older than grace period."""
        past_time = timezone.now() - timedelta(seconds=120)

        old_msg = OutboxMessage.objects.create(
            institution_id=self.institution_id,
            event_type="test.stalled.event",
            payload={},
            idempotency_key="stalled_1",
            status=OutboxStatus.PENDING,
            scheduled_at=past_time,
        )

        recent_msg = OutboxMessage.objects.create(
            institution_id=self.institution_id,
            event_type="test.recent.event",
            payload={},
            idempotency_key="recent_1",
            status=OutboxStatus.PENDING,
            scheduled_at=timezone.now(),
        )

        with mock.patch("apps.common.outbox.tasks.dispatch_outbox_message.delay") as mock_delay:
            dispatched = sweep_pending_outbox_messages(grace_seconds=60)

            self.assertEqual(dispatched, 1)
            mock_delay.assert_called_once_with(str(old_msg.id))
