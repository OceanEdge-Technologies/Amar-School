"""URL routes for exam setup (OCE-41 / M5.5)."""

from django.urls import path

from .views import ExamDetailView, ExamListCreateView, ExamTypeDetailView, ExamTypeListCreateView

app_name = "exams"

urlpatterns = [
    path("exam-types/", ExamTypeListCreateView.as_view(), name="exam-type-list"),
    path("exam-types/<uuid:id>/", ExamTypeDetailView.as_view(), name="exam-type-detail"),
    path("exams/", ExamListCreateView.as_view(), name="exam-list"),
    path("exams/<uuid:id>/", ExamDetailView.as_view(), name="exam-detail"),
    path(
        "institutions/<str:institution_id>/exam-types/",
        ExamTypeListCreateView.as_view(),
        name="inst-exam-type-list",
    ),
    path(
        "institutions/<str:institution_id>/exam-types/<uuid:id>/",
        ExamTypeDetailView.as_view(),
        name="inst-exam-type-detail",
    ),
    path(
        "institutions/<str:institution_id>/exams/",
        ExamListCreateView.as_view(),
        name="inst-exam-list",
    ),
    path(
        "institutions/<str:institution_id>/exams/<uuid:id>/",
        ExamDetailView.as_view(),
        name="inst-exam-detail",
    ),
]
