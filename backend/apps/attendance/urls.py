"""URL routes for attendance management (OCE-40 / M5.4)."""

from django.urls import path

from .views import (
    AttendancePeriodDetailView,
    AttendancePeriodListCreateView,
    AttendanceRecordDetailView,
    AttendanceRecordListView,
    AttendanceSummaryView,
    BulkAttendanceView,
    StudentAttendanceSummaryView,
)

app_name = "attendance"

urlpatterns = [
    path("attendance/periods/", AttendancePeriodListCreateView.as_view(), name="period-list"),
    path(
        "attendance/periods/<uuid:id>/", AttendancePeriodDetailView.as_view(), name="period-detail"
    ),
    path("attendance/", AttendanceRecordListView.as_view(), name="record-list"),
    path("attendance/bulk/", BulkAttendanceView.as_view(), name="bulk-record"),
    path("attendance/summary/", AttendanceSummaryView.as_view(), name="summary"),
    path("attendance/<uuid:id>/", AttendanceRecordDetailView.as_view(), name="record-detail"),
    path(
        "students/<uuid:student_id>/attendance-summary/",
        StudentAttendanceSummaryView.as_view(),
        name="student-summary",
    ),
    path(
        "institutions/<str:institution_id>/attendance/periods/",
        AttendancePeriodListCreateView.as_view(),
        name="inst-period-list",
    ),
    path(
        "institutions/<str:institution_id>/attendance/periods/<uuid:id>/",
        AttendancePeriodDetailView.as_view(),
        name="inst-period-detail",
    ),
    path(
        "institutions/<str:institution_id>/attendance/",
        AttendanceRecordListView.as_view(),
        name="inst-record-list",
    ),
    path(
        "institutions/<str:institution_id>/attendance/bulk/",
        BulkAttendanceView.as_view(),
        name="inst-bulk-record",
    ),
    path(
        "institutions/<str:institution_id>/attendance/summary/",
        AttendanceSummaryView.as_view(),
        name="inst-summary",
    ),
    path(
        "institutions/<str:institution_id>/attendance/<uuid:id>/",
        AttendanceRecordDetailView.as_view(),
        name="inst-record-detail",
    ),
    path(
        "institutions/<str:institution_id>/students/<uuid:student_id>/attendance-summary/",
        StudentAttendanceSummaryView.as_view(),
        name="inst-student-summary",
    ),
]
