"""URL routes for Student Profiles and Enrollment Management (OCE-38 / M5.2)."""

from django.urls import path

from .views import (
    StudentArchiveView,
    StudentDetailView,
    StudentImportCommitView,
    StudentImportPreviewView,
    StudentListCreateView,
    StudentSelfContactPhoneView,
)

app_name = "students"

urlpatterns = [
    # Header or query-scoped routes
    path("students/", StudentListCreateView.as_view(), name="student-list-create"),
    path(
        "students/import/preview/",
        StudentImportPreviewView.as_view(),
        name="student-import-preview",
    ),
    path(
        "students/import/commit/",
        StudentImportCommitView.as_view(),
        name="student-import-commit",
    ),
    path(
        "students/me/contact-phone/",
        StudentSelfContactPhoneView.as_view(),
        name="student-self-contact-phone",
    ),
    path("students/<str:id>/", StudentDetailView.as_view(), name="student-detail"),
    path("students/<str:id>/archive/", StudentArchiveView.as_view(), name="student-archive"),
    # Institution URL-scoped routes
    path(
        "institutions/<str:institution_id>/students/",
        StudentListCreateView.as_view(),
        name="inst-student-list-create",
    ),
    path(
        "institutions/<str:institution_id>/students/me/contact-phone/",
        StudentSelfContactPhoneView.as_view(),
        name="inst-student-self-contact-phone",
    ),
    path(
        "institutions/<str:institution_id>/students/<str:id>/",
        StudentDetailView.as_view(),
        name="inst-student-detail",
    ),
    path(
        "institutions/<str:institution_id>/students/<str:id>/archive/",
        StudentArchiveView.as_view(),
        name="inst-student-archive",
    ),
]
