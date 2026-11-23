"""Production AI tool endpoints with entitlement and privacy enforcement (OCE-54)."""

from __future__ import annotations

import time

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.common.audit.models import AuditSource
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.subscriptions.exceptions import EntitlementRequired
from apps.users.permissions import get_active_membership

from .interface import (
    NoteAnalysisResult,
    QuestionGenerationResult,
    ShortAnswerGenerationResult,
)
from .serializers import AINoteAnalysisRequestSerializer, AIQuestionRequestSerializer
from .service import AIService, AIServiceError


def _error_envelope(code: str, message: str) -> dict:
    return {"error": {"code": code, "message": message, "details": {}}}


def _question_payload(
    result: QuestionGenerationResult | ShortAnswerGenerationResult,
    *,
    question_type: str,
) -> dict:
    if question_type == AIQuestionRequestSerializer.TYPE_SHORT_ANSWER:
        return {
            "success": True,
            "type": question_type,
            "topic": result.topic,
            "class_level": result.class_level,
            "provider": result.provider,
            "questions": [
                {
                    "id": index + 1,
                    "question_text": item.question_text,
                    "expected_answer": item.expected_answer,
                    "explanation": item.explanation,
                    "difficulty": item.difficulty,
                }
                for index, item in enumerate(result.questions)
            ],
        }
    return {
        "success": True,
        "type": question_type,
        "topic": result.topic,
        "class_level": result.class_level,
        "provider": result.provider,
        "questions": [
            {
                "id": item.id,
                "question_text": item.question_text,
                "options": item.options,
                "correct_option_index": item.correct_option_index,
                "explanation": item.explanation,
                "difficulty": item.difficulty,
            }
            for item in result.questions
        ],
    }


def _note_payload(result: NoteAnalysisResult) -> dict:
    return {
        "success": True,
        "summary": result.summary,
        "key_concepts": result.key_concepts,
        "suggested_questions": result.suggested_questions,
        "provider": result.provider,
    }


class BaseAIView(APIView):
    """Resolve the active institution for AI calls without weakening tenancy."""

    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        institution_id = kwargs.get("institution_id")
        if institution_id:
            if str(institution_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(institution_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=institution_id)
        elif not getattr(request, "tenant", None):
            header = request.headers.get("X-Institution-ID") or request.query_params.get(
                "institution_id"
            )
            if header:
                if str(header).isdigit():
                    request.tenant = generics.get_object_or_404(Institution, id=int(header))
                else:
                    request.tenant = generics.get_object_or_404(Institution, code=header)
        super().initial(request, *args, **kwargs)

    def get_tenant(self, request) -> Institution:
        tenant = getattr(request, "tenant", None)
        if not tenant:
            raise DRFValidationError({"institution": "Active institution context is required."})
        return tenant

    def get_membership(self, request):
        membership = get_active_membership(request.user, self.get_tenant(request))
        if membership is None:
            raise PermissionDenied("No active membership in this institution.")
        return membership

    def audit(
        self,
        request,
        *,
        action_code: str,
        tool: str,
        metadata: dict | None = None,
    ) -> None:
        tenant = self.get_tenant(request)
        membership = get_active_membership(request.user, tenant)
        record_audit_event(
            action_code=action_code,
            entity_type="ai_request",
            institution=tenant,
            actor_user=request.user,
            actor_membership=membership,
            source=AuditSource.API,
            ip_address=request.META.get("REMOTE_ADDR"),
            request_id=get_current_request_id() or "",
            metadata={"tool": tool, **(metadata or {})},
        )

    def handle_error(self, request, exc, *, tool: str, started: float):
        """Map service failures to safe responses and audit without prompt text."""
        duration_ms = round((time.monotonic() - started) * 1000)
        if isinstance(exc, EntitlementRequired):
            self.audit(
                request,
                action_code="ai.entitlement_denied",
                tool=tool,
                metadata={"error_code": "ENTITLEMENT_REQUIRED", "duration_ms": duration_ms},
            )
            raise exc
        if isinstance(exc, PermissionDenied):
            self.audit(
                request,
                action_code="ai.request.failed",
                tool=tool,
                metadata={"error_code": "PERMISSION_DENIED", "duration_ms": duration_ms},
            )
            raise
        if isinstance(exc, DjangoValidationError):
            self.audit(
                request,
                action_code="ai.request.failed",
                tool=tool,
                metadata={"error_code": "VALIDATION_ERROR", "duration_ms": duration_ms},
            )
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        if isinstance(exc, AIServiceError):
            self.audit(
                request,
                action_code="ai.request.failed",
                tool=tool,
                metadata={"error_code": "AI_PROVIDER_UNAVAILABLE", "duration_ms": duration_ms},
            )
            return Response(
                _error_envelope(
                    "AI_PROVIDER_UNAVAILABLE", "AI service is temporarily unavailable."
                ),
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        raise exc


class AIQuestionsView(BaseAIView):
    """Generate approved AI question types for Premium institutions."""

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        serializer = AIQuestionRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        question_type = data["type"]
        tool = "short_answer" if question_type == "short_answer" else "mcq"
        started = time.monotonic()

        try:
            if question_type == AIQuestionRequestSerializer.TYPE_SHORT_ANSWER:
                result = AIService.generate_short_answers(
                    institution=tenant,
                    user=request.user,
                    topic=data["topic"],
                    class_level=data["class_level"],
                    count=data["count"],
                    difficulty=data["difficulty"],
                )
            else:
                result = AIService.generate_questions(
                    institution=tenant,
                    user=request.user,
                    topic=data["topic"],
                    class_level=data["class_level"],
                    count=data["count"],
                    difficulty=data["difficulty"],
                )
        except Exception as exc:  # noqa: BLE001 - mapped to safe responses
            return self.handle_error(request, exc, tool=tool, started=started)

        audit_metadata = {
            "provider": result.provider,
            "count": len(result.questions),
            "duration_ms": round((time.monotonic() - started) * 1000),
        }
        if question_type == AIQuestionRequestSerializer.TYPE_SHORT_ANSWER:
            self.audit(
                request,
                action_code="ai.short_answers.generated",
                tool=tool,
                metadata=audit_metadata,
            )
        else:
            self.audit(
                request,
                action_code="ai.questions.generated",
                tool=tool,
                metadata=audit_metadata,
            )
        return Response(_question_payload(result, question_type=question_type))


class AINoteAnalysisView(BaseAIView):
    """Analyze teacher-authored lesson text for Premium institutions."""

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        serializer = AINoteAnalysisRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        started = time.monotonic()

        try:
            result = AIService.analyze_note(
                institution=tenant,
                user=request.user,
                note_text=data["note_text"],
                subject=data.get("subject") or None,
            )
        except Exception as exc:  # noqa: BLE001 - mapped to safe responses
            return self.handle_error(request, exc, tool="note_analysis", started=started)

        self.audit(
            request,
            action_code="ai.note_analyzed",
            tool="note_analysis",
            metadata={
                "provider": result.provider,
                "key_concept_count": len(result.key_concepts),
                "duration_ms": round((time.monotonic() - started) * 1000),
            },
        )
        return Response(_note_payload(result))
