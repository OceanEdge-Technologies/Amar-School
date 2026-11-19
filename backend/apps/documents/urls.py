"""URL routes for restricted student documents (OCE-48 / M5.12)."""

from django.urls import path

from .views import (
    StudentDocumentDetailView,
    StudentDocumentDownloadView,
    StudentDocumentListCreateView,
)

app_name = "documents"

urlpatterns = [
    path("documents/", StudentDocumentListCreateView.as_view(), name="document-list-create"),
    path("documents/<uuid:id>/", StudentDocumentDetailView.as_view(), name="document-detail"),
    path(
        "documents/<uuid:id>/download/",
        StudentDocumentDownloadView.as_view(),
        name="document-download",
    ),
    path(
        "institutions/<str:institution_id>/documents/",
        StudentDocumentListCreateView.as_view(),
        name="inst-document-list-create",
    ),
    path(
        "institutions/<str:institution_id>/documents/<uuid:id>/",
        StudentDocumentDetailView.as_view(),
        name="inst-document-detail",
    ),
    path(
        "institutions/<str:institution_id>/documents/<uuid:id>/download/",
        StudentDocumentDownloadView.as_view(),
        name="inst-document-download",
    ),
]
