"""Tests for notification providers (SMS, Email, Push) and dev inspection endpoints."""

from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.common.notifications.factory import (
    get_email_provider,
    get_push_provider,
    get_sms_provider,
)
from apps.common.notifications.mock import (
    MockEmailProvider,
    MockPushProvider,
    MockSMSProvider,
)
from apps.common.views import dev_messages_inspection_view


class NotificationProviderTests(SimpleTestCase):
    def setUp(self):
        MockSMSProvider.clear()
        MockPushProvider.clear()

    def tearDown(self):
        MockSMSProvider.clear()
        MockPushProvider.clear()

    def test_mock_sms_send_and_outbox_recording(self):
        """MockSMSProvider records sent SMS in memory and returns standardized result."""
        provider = MockSMSProvider()
        result = provider.send_sms(
            recipient="01712345678",
            message_text="আপনার সন্তানের আজকের উপস্থিতি: উপস্থিত।",
            institution_id=10,
        )

        self.assertTrue(result.success)
        self.assertEqual(result.status, "DELIVERED")
        self.assertEqual(result.provider, "mock")

        outbox = MockSMSProvider.get_outbox()
        self.assertEqual(len(outbox), 1)
        self.assertEqual(outbox[0]["recipient"], "01712345678")
        self.assertEqual(outbox[0]["institution_id"], 10)

    def test_mock_sms_tenant_filter(self):
        """get_outbox(institution_id) correctly scopes sent messages by tenant."""
        provider = MockSMSProvider()
        provider.send_sms("01700000001", "Msg 1", institution_id=101)
        provider.send_sms("01700000002", "Msg 2", institution_id=102)

        inst_101_msgs = MockSMSProvider.get_outbox(institution_id=101)
        self.assertEqual(len(inst_101_msgs), 1)
        self.assertEqual(inst_101_msgs[0]["recipient"], "01700000001")

    def test_mock_sms_bulk_send(self):
        """send_bulk_sms sends to multiple recipients."""
        provider = MockSMSProvider()
        results = provider.send_bulk_sms(
            recipients=["01711111111", "01722222222"],
            message_text="বার্ষিক পরীক্ষার ফলাফল প্রকাশিত হয়েছে।",
            institution_id=10,
        )
        self.assertEqual(len(results), 2)
        self.assertTrue(all(r.success for r in results))
        self.assertEqual(len(MockSMSProvider.get_outbox()), 2)

    def test_mock_sms_failure_simulation(self):
        """Simulated gateway failure returns failure result."""
        provider = MockSMSProvider(simulate_failure=True)
        result = provider.send_sms("01799999999", "Failed Msg", institution_id=10)
        self.assertFalse(result.success)
        self.assertEqual(result.status, "FAILED")
        self.assertIn("Simulated mock gateway failure", result.error_message)

    def test_mock_email_send(self):
        """MockEmailProvider sends email via Django mail backend."""
        provider = MockEmailProvider()
        sent = provider.send_email(
            to_email="guardian@example.com",
            subject="পরীক্ষার রুটিন",
            body="আগামীকাল গণিত পরীক্ষা অনুষ্ঠিত হবে।",
        )
        self.assertTrue(sent)

    def test_mock_push_send(self):
        """MockPushProvider records push notification."""
        provider = MockPushProvider()
        sent = provider.send_push(
            device_tokens=["token_xyz_123"],
            title="ছুটির আবেদন অনুমোদিত",
            body="আপনার ছুটির আবেদন অনুমোদন করা হয়েছে।",
            data={"leave_id": 5},
        )
        self.assertTrue(sent)
        self.assertEqual(len(MockPushProvider.get_outbox()), 1)

    def test_factories_return_default_providers(self):
        """Factory functions instantiate mock providers."""
        self.assertIsInstance(get_sms_provider(), MockSMSProvider)
        self.assertIsInstance(get_email_provider(), MockEmailProvider)
        self.assertIsInstance(get_push_provider(), MockPushProvider)


class DevMessagesInspectionViewTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()
        MockSMSProvider.clear()
        MockPushProvider.clear()

    def tearDown(self):
        MockSMSProvider.clear()
        MockPushProvider.clear()

    @override_settings(DEBUG=True)
    def test_get_dev_messages_debug_mode(self):
        """GET /api/v1/dev/messages/ returns sent mock messages in development."""
        provider = MockSMSProvider()
        provider.send_sms("01812345678", "টেস্ট বার্তা", institution_id=5)

        request = self.factory.get("/api/v1/dev/messages/?institution_id=5")
        response = dev_messages_inspection_view(request)

        self.assertEqual(response.status_code, 200)
        import json

        data = json.loads(response.content)
        self.assertEqual(len(data["data"]["sms_messages"]), 1)
        self.assertEqual(data["data"]["sms_messages"][0]["recipient"], "01812345678")

    @override_settings(DEBUG=True)
    def test_delete_dev_messages_clears_outbox(self):
        """DELETE /api/v1/dev/messages/ resets queues."""
        provider = MockSMSProvider()
        provider.send_sms("01800000000", "Clear me", institution_id=1)
        self.assertEqual(len(MockSMSProvider.get_outbox()), 1)

        request = self.factory.delete("/api/v1/dev/messages/")
        response = dev_messages_inspection_view(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(MockSMSProvider.get_outbox()), 0)

    @override_settings(DEBUG=False)
    def test_dev_messages_disabled_in_production(self):
        """Dev inspection endpoint returns 404 in production."""
        request = self.factory.get("/api/v1/dev/messages/")
        response = dev_messages_inspection_view(request)
        self.assertEqual(response.status_code, 404)
