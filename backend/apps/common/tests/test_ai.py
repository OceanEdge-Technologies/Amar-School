"""Tests for AI provider abstraction, Bangla mock generator, and dev preview view."""

import json

from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.common.ai.factory import get_ai_provider
from apps.common.ai.mock import DeterministicBanglaMockAIProvider
from apps.common.views import dev_ai_preview_view


class AIProviderTests(SimpleTestCase):
    def test_generate_questions_bangla_mock(self):
        """Mock AI generates structured, curriculum-accurate Bangla questions."""
        provider = DeterministicBanglaMockAIProvider()
        result = provider.generate_questions(
            topic="পীথাগোরাসের উপপাদ্য",
            class_level="অষ্টম শ্রেণি",
            count=3,
            difficulty="medium",
        )

        self.assertTrue(result.success)
        self.assertEqual(result.topic, "পীথাগোরাসের উপপাদ্য")
        self.assertEqual(len(result.questions), 3)

        for q in result.questions:
            self.assertIn("পীথাগোরাসের উপপাদ্য", q.question_text)
            self.assertEqual(len(q.options), 4)
            self.assertIn(q.correct_option_index, [0, 1, 2, 3])
            self.assertTrue(len(q.explanation) > 0)
            self.assertEqual(q.difficulty, "medium")

    def test_generate_short_answers_bangla_mock(self):
        """Mock AI returns the requested number of Bangla short-answer items."""
        provider = DeterministicBanglaMockAIProvider()
        result = provider.generate_short_answers(
            topic="পীথাগোরাসের উপপাদ্য",
            class_level="অষ্টম শ্রেণি",
            count=7,
            difficulty="hard",
        )

        self.assertTrue(result.success)
        self.assertEqual(result.topic, "পীথাগোরাসের উপপাদ্য")
        self.assertEqual(result.class_level, "অষ্টম শ্রেণি")
        self.assertEqual(len(result.questions), 7)

        for q in result.questions:
            self.assertTrue(any("\u0980" <= ch <= "\u09ff" for ch in q.question_text))
            self.assertTrue(any("\u0980" <= ch <= "\u09ff" for ch in q.expected_answer))
            self.assertTrue(q.explanation)
            self.assertEqual(q.difficulty, "hard")

    def test_analyze_note_bangla_mock(self):
        """Mock AI extracts structured summary and key concepts from lesson notes."""
        provider = DeterministicBanglaMockAIProvider()
        note = "সালোকসংশ্লেষণ হলো উদ্ভিদের শর্করা জাতীয় খাদ্য তৈরির একটি জৈব রাসায়নিক প্রক্রিয়া।"
        result = provider.analyze_note(note, subject="বিজ্ঞান")

        self.assertTrue(result.success)
        self.assertIn("সালোকসংশ্লেষণ", result.summary)
        self.assertTrue(len(result.key_concepts) >= 2)
        self.assertTrue(len(result.suggested_questions) >= 1)

    def test_ai_failure_simulation(self):
        """Simulated provider quota or network failure returns error result."""
        provider = DeterministicBanglaMockAIProvider(simulate_failure=True)
        res_q = provider.generate_questions("ত্রিকোণমিতি", "নবম শ্রেণি")
        self.assertFalse(res_q.success)
        self.assertIn("Simulated AI provider", res_q.error_message)

        res_n = provider.analyze_note("কিছু পাঠ্য")
        self.assertFalse(res_n.success)
        self.assertIn("Simulated AI provider", res_n.error_message)

        res_s = provider.generate_short_answers("ত্রিকোণমিতি", "নবম শ্রেণি")
        self.assertFalse(res_s.success)
        self.assertIn("Simulated AI provider", res_s.error_message)

    def test_get_ai_provider_factory(self):
        """get_ai_provider() returns DeterministicBanglaMockAIProvider."""
        self.assertIsInstance(get_ai_provider(), DeterministicBanglaMockAIProvider)


class DevAIPreviewViewTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()

    @override_settings(DEBUG=True)
    def test_preview_generate_questions_success(self):
        """POST /api/v1/dev/ai/ triggers question generation in development."""
        payload = {
            "action": "generate_questions",
            "topic": "উৎপাদক বিশ্লেষণ",
            "class_level": "সপ্তম শ্রেণি",
            "count": 2,
        }
        request = self.factory.post(
            "/api/v1/dev/ai/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        response = dev_ai_preview_view(request)
        self.assertEqual(response.status_code, 200)

        data = json.loads(response.content)
        self.assertTrue(data["success"])
        self.assertEqual(len(data["questions"]), 2)

    @override_settings(DEBUG=True)
    def test_preview_analyze_note_success(self):
        """POST /api/v1/dev/ai/ triggers note analysis in development."""
        payload = {
            "action": "analyze_note",
            "note_text": "১৯৫২ সালের ভাষা আন্দোলন বাঙালি জাতীয়তাবাদের মূল ভিত্তি।",
        }
        request = self.factory.post(
            "/api/v1/dev/ai/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        response = dev_ai_preview_view(request)
        self.assertEqual(response.status_code, 200)

        data = json.loads(response.content)
        self.assertTrue(data["success"])
        self.assertIn("বাঙালি জাতীয়তাবাদ", data["summary"])

    @override_settings(DEBUG=True)
    def test_preview_unsupported_action_400(self):
        """Unsupported action returns 400 Bad Request."""
        payload = {"action": "unsupported_unknown_action"}
        request = self.factory.post(
            "/api/v1/dev/ai/",
            data=json.dumps(payload),
            content_type="application/json",
        )
        response = dev_ai_preview_view(request)
        self.assertEqual(response.status_code, 400)

    @override_settings(DEBUG=False)
    def test_preview_disabled_in_production(self):
        """Dev AI preview endpoint returns 404 in production."""
        request = self.factory.post(
            "/api/v1/dev/ai/",
            data=json.dumps({"action": "generate_questions"}),
            content_type="application/json",
        )
        response = dev_ai_preview_view(request)
        self.assertEqual(response.status_code, 404)
