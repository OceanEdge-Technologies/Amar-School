"""Production AI tool routes (OCE-54)."""

from django.urls import path

from .views import AINoteAnalysisView, AIQuestionsView

app_name = "ai"

urlpatterns = [
    path("ai/questions/", AIQuestionsView.as_view(), name="ai-questions"),
    path("ai/notes/analyze/", AINoteAnalysisView.as_view(), name="ai-note-analysis"),
    path(
        "institutions/<str:institution_id>/ai/questions/",
        AIQuestionsView.as_view(),
        name="inst-ai-questions",
    ),
    path(
        "institutions/<str:institution_id>/ai/notes/analyze/",
        AINoteAnalysisView.as_view(),
        name="inst-ai-note-analysis",
    ),
]
