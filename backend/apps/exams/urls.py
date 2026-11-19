"""URL routes for exam setup (OCE-41 / M5.5)."""

from django.urls import path

from .views import (
    ExamApproveView,
    ExamDetailView,
    ExamListCreateView,
    ExamMarksView,
    ExamPublishView,
    ExamRejectView,
    ExamResultsView,
    ExamSubmitView,
    ExamTypeDetailView,
    ExamTypeListCreateView,
    MyResultsView,
    StudentResultsView,
)

app_name = "exams"

urlpatterns = [
    path("exam-types/", ExamTypeListCreateView.as_view(), name="exam-type-list"),
    path("exam-types/<uuid:id>/", ExamTypeDetailView.as_view(), name="exam-type-detail"),
    path("exams/", ExamListCreateView.as_view(), name="exam-list"),
    path("exams/<uuid:id>/", ExamDetailView.as_view(), name="exam-detail"),
    path("exams/<uuid:id>/marks/", ExamMarksView.as_view(), name="exam-marks"),
    path("exams/<uuid:id>/submit/", ExamSubmitView.as_view(), name="exam-submit"),
    path("exams/<uuid:id>/approve/", ExamApproveView.as_view(), name="exam-approve"),
    path("exams/<uuid:id>/reject/", ExamRejectView.as_view(), name="exam-reject"),
    path("exams/<uuid:id>/publish/", ExamPublishView.as_view(), name="exam-publish"),
    path("exams/<uuid:id>/results/", ExamResultsView.as_view(), name="exam-results"),
    path("my-results/", MyResultsView.as_view(), name="my-results"),
    path(
        "students/<uuid:student_id>/results/",
        StudentResultsView.as_view(),
        name="student-results",
    ),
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
    path(
        "institutions/<str:institution_id>/exams/<uuid:id>/marks/",
        ExamMarksView.as_view(),
        name="inst-exam-marks",
    ),
    path(
        "institutions/<str:institution_id>/exams/<uuid:id>/submit/",
        ExamSubmitView.as_view(),
        name="inst-exam-submit",
    ),
    path(
        "institutions/<str:institution_id>/exams/<uuid:id>/approve/",
        ExamApproveView.as_view(),
        name="inst-exam-approve",
    ),
    path(
        "institutions/<str:institution_id>/exams/<uuid:id>/reject/",
        ExamRejectView.as_view(),
        name="inst-exam-reject",
    ),
    path(
        "institutions/<str:institution_id>/exams/<uuid:id>/publish/",
        ExamPublishView.as_view(),
        name="inst-exam-publish",
    ),
    path(
        "institutions/<str:institution_id>/exams/<uuid:id>/results/",
        ExamResultsView.as_view(),
        name="inst-exam-results",
    ),
    path(
        "institutions/<str:institution_id>/students/<uuid:student_id>/results/",
        StudentResultsView.as_view(),
        name="inst-student-results",
    ),
]
