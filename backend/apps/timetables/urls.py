"""URL routes for timetables (OCE-57 / M5.21)."""

from django.urls import path

from .views import TimetableDetailView, TimetableListCreateView

app_name = "timetables"

urlpatterns = [
    path("timetables/", TimetableListCreateView.as_view(), name="timetable-list-create"),
    path("timetables/<uuid:id>/", TimetableDetailView.as_view(), name="timetable-detail"),
    path(
        "institutions/<str:institution_id>/timetables/",
        TimetableListCreateView.as_view(),
        name="inst-timetable-list-create",
    ),
    path(
        "institutions/<str:institution_id>/timetables/<uuid:id>/",
        TimetableDetailView.as_view(),
        name="inst-timetable-detail",
    ),
]
