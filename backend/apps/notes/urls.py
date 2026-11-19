"""URL routes for class notes (OCE-47 / M5.11)."""

from django.urls import path

from .views import NoteDetailView, NoteDownloadView, NoteListCreateView

app_name = "notes"

urlpatterns = [
    path("notes/", NoteListCreateView.as_view(), name="note-list-create"),
    path("notes/<uuid:id>/", NoteDetailView.as_view(), name="note-detail"),
    path("notes/<uuid:id>/download/", NoteDownloadView.as_view(), name="note-download"),
    path(
        "institutions/<str:institution_id>/notes/",
        NoteListCreateView.as_view(),
        name="inst-note-list-create",
    ),
    path(
        "institutions/<str:institution_id>/notes/<uuid:id>/",
        NoteDetailView.as_view(),
        name="inst-note-detail",
    ),
    path(
        "institutions/<str:institution_id>/notes/<uuid:id>/download/",
        NoteDownloadView.as_view(),
        name="inst-note-download",
    ),
]
