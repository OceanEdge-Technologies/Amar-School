"""URL routes for reports (OCE-49 / M5.13)."""

from django.urls import path

from .views import MonthlyAttendanceReportView, ReportSummaryView

app_name = "reports"

urlpatterns = [
    path("reports/summary/", ReportSummaryView.as_view(), name="report-summary"),
    path(
        "reports/attendance/monthly/",
        MonthlyAttendanceReportView.as_view(),
        name="monthly-attendance-report",
    ),
    path(
        "institutions/<str:institution_id>/reports/summary/",
        ReportSummaryView.as_view(),
        name="inst-report-summary",
    ),
    path(
        "institutions/<str:institution_id>/reports/attendance/monthly/",
        MonthlyAttendanceReportView.as_view(),
        name="inst-monthly-attendance-report",
    ),
]
