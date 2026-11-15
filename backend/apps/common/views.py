"""Development inspection endpoints for zero-cost mocks (active only when DEBUG=True)."""

from django.conf import settings
from django.http import Http404, JsonResponse
from rest_framework import status
from rest_framework.decorators import api_view

from .ai.factory import get_ai_provider
from .notifications.mock import MockEmailProvider, MockPushProvider, MockSMSProvider


@api_view(["GET", "DELETE"])
def dev_messages_inspection_view(request):
    """Inspect or reset sent mock SMS, email, and push messages during development."""
    if not settings.DEBUG:
        raise Http404("Development endpoints are disabled in production.")

    if request.method == "DELETE":
        MockSMSProvider.clear()
        MockEmailProvider.clear()
        MockPushProvider.clear()
        return JsonResponse({"status": "cleared", "message": "Mock message queues cleared."})

    institution_id = request.GET.get("institution_id")
    inst_int = int(institution_id) if institution_id and institution_id.isdigit() else None

    return JsonResponse(
        {
            "status": "active",
            "environment": "development",
            "data": {
                "sms_messages": MockSMSProvider.get_outbox(inst_int),
                "email_messages": MockEmailProvider.get_outbox(inst_int),
                "push_notifications": MockPushProvider.get_outbox(inst_int),
            },
        }
    )


@api_view(["POST"])
def dev_ai_preview_view(request):
    """Test AI question generation and note analysis mocks during development."""
    if not settings.DEBUG:
        raise Http404("Development endpoints are disabled in production.")

    action = request.data.get("action", "generate_questions")
    ai_provider = get_ai_provider()

    if action == "generate_questions":
        topic = request.data.get("topic", "ভগ্নাংশ ও দশমিক")
        class_level = request.data.get("class_level", "অষ্টম শ্রেণি")
        count = int(request.data.get("count", 3))
        res = ai_provider.generate_questions(topic=topic, class_level=class_level, count=count)
        return JsonResponse(
            {
                "success": res.success,
                "topic": res.topic,
                "class_level": res.class_level,
                "provider": res.provider,
                "questions": [
                    {
                        "id": q.id,
                        "question_text": q.question_text,
                        "options": q.options,
                        "correct_option_index": q.correct_option_index,
                        "explanation": q.explanation,
                        "difficulty": q.difficulty,
                    }
                    for q in res.questions
                ],
            }
        )

    if action == "analyze_note":
        note_text = request.data.get(
            "note_text",
            "আজকের পাঠে আমরা বাংলাদেশের ষড়ঋতু ও তাদের আবহাওয়া পরিবর্তন নিয়ে আলোচনা করেছি।",
        )
        res = ai_provider.analyze_note(note_text)
        return JsonResponse(
            {
                "success": res.success,
                "summary": res.summary,
                "key_concepts": res.key_concepts,
                "suggested_questions": res.suggested_questions,
                "provider": res.provider,
            }
        )

    return JsonResponse(
        {"error": f"Unsupported AI action: '{action}'"},
        status=status.HTTP_400_BAD_REQUEST,
    )
