"""URL routes for feedback and observations (OCE-53 / M5.17)."""

from django.urls import path

from .views import (
    ObservationDetailView,
    ObservationListCreateView,
    ObservationRespondView,
    TeacherFeedbackListCreateView,
    TeacherFeedbackModerateView,
    TeacherFeedbackSummaryView,
)

app_name = "feedback"

urlpatterns = [
    path("feedback/teacher/", TeacherFeedbackListCreateView.as_view(), name="feedback-list"),
    path(
        "feedback/teacher/summary/",
        TeacherFeedbackSummaryView.as_view(),
        name="feedback-summary",
    ),
    path(
        "feedback/teacher/<uuid:id>/moderate/",
        TeacherFeedbackModerateView.as_view(),
        name="feedback-moderate",
    ),
    path("feedback/observations/", ObservationListCreateView.as_view(), name="observation-list"),
    path(
        "feedback/observations/<uuid:id>/",
        ObservationDetailView.as_view(),
        name="observation-detail",
    ),
    path(
        "feedback/observations/<uuid:id>/respond/",
        ObservationRespondView.as_view(),
        name="observation-respond",
    ),
    path(
        "institutions/<str:institution_id>/feedback/teacher/",
        TeacherFeedbackListCreateView.as_view(),
        name="inst-feedback-list",
    ),
    path(
        "institutions/<str:institution_id>/feedback/teacher/summary/",
        TeacherFeedbackSummaryView.as_view(),
        name="inst-feedback-summary",
    ),
    path(
        "institutions/<str:institution_id>/feedback/teacher/<uuid:id>/moderate/",
        TeacherFeedbackModerateView.as_view(),
        name="inst-feedback-moderate",
    ),
    path(
        "institutions/<str:institution_id>/feedback/observations/",
        ObservationListCreateView.as_view(),
        name="inst-observation-list",
    ),
    path(
        "institutions/<str:institution_id>/feedback/observations/<uuid:id>/",
        ObservationDetailView.as_view(),
        name="inst-observation-detail",
    ),
    path(
        "institutions/<str:institution_id>/feedback/observations/<uuid:id>/respond/",
        ObservationRespondView.as_view(),
        name="inst-observation-respond",
    ),
]
