"""URL routes for Teacher Profiles and Teacher-Subject Assignments (OCE-39 / M5.3)."""

from django.urls import path

from .views import (
    TeacherDeactivateView,
    TeacherDetailView,
    TeacherImportCommitView,
    TeacherImportPreviewView,
    TeacherListCreateView,
    TeacherReactivateView,
    TeacherSubjectDetailView,
    TeacherSubjectListCreateView,
)

app_name = "teachers"

urlpatterns = [
    # Header or query-scoped routes
    path("teachers/", TeacherListCreateView.as_view(), name="teacher-list-create"),
    path(
        "teachers/import/preview/",
        TeacherImportPreviewView.as_view(),
        name="teacher-import-preview",
    ),
    path(
        "teachers/import/commit/",
        TeacherImportCommitView.as_view(),
        name="teacher-import-commit",
    ),
    path("teachers/<uuid:id>/", TeacherDetailView.as_view(), name="teacher-detail"),
    path(
        "teachers/<uuid:id>/deactivate/",
        TeacherDeactivateView.as_view(),
        name="teacher-deactivate",
    ),
    path(
        "teachers/<uuid:id>/reactivate/",
        TeacherReactivateView.as_view(),
        name="teacher-reactivate",
    ),
    path(
        "teachers/<uuid:id>/subjects/",
        TeacherSubjectListCreateView.as_view(),
        name="teacher-subject-list-create",
    ),
    path(
        "teachers/<uuid:id>/subjects/<uuid:subject_id>/",
        TeacherSubjectDetailView.as_view(),
        name="teacher-subject-detail",
    ),
    # Institution URL-scoped mirrors
    path(
        "institutions/<str:institution_id>/teachers/",
        TeacherListCreateView.as_view(),
        name="inst-teacher-list-create",
    ),
    path(
        "institutions/<str:institution_id>/teachers/<uuid:id>/",
        TeacherDetailView.as_view(),
        name="inst-teacher-detail",
    ),
    path(
        "institutions/<str:institution_id>/teachers/<uuid:id>/deactivate/",
        TeacherDeactivateView.as_view(),
        name="inst-teacher-deactivate",
    ),
    path(
        "institutions/<str:institution_id>/teachers/<uuid:id>/reactivate/",
        TeacherReactivateView.as_view(),
        name="inst-teacher-reactivate",
    ),
    path(
        "institutions/<str:institution_id>/teachers/<uuid:id>/subjects/",
        TeacherSubjectListCreateView.as_view(),
        name="inst-teacher-subject-list-create",
    ),
    path(
        "institutions/<str:institution_id>/teachers/<uuid:id>/subjects/<uuid:subject_id>/",
        TeacherSubjectDetailView.as_view(),
        name="inst-teacher-subject-detail",
    ),
]
