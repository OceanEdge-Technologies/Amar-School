"""URL routing for API v1."""

from django.urls import include, path

from apps.common.observability.views import shared_services_health_check

from .health import (
    cache_health_check,
    celery_health_check,
    liveness_check,
    readiness_check,
)
from .views import ApiV1RootView

app_name = "api_v1"

urlpatterns = [
    path("", ApiV1RootView.as_view(), name="root"),
    path("health/live", liveness_check, name="health-live"),
    path("health/live/", liveness_check),
    path("health/ready", readiness_check, name="health-ready"),
    path("health/ready/", readiness_check),
    path("health/celery", celery_health_check, name="health-celery"),
    path("health/celery/", celery_health_check),
    path("health/cache", cache_health_check, name="health-cache"),
    path("health/cache/", cache_health_check),
    path("health/services", shared_services_health_check, name="health-services"),
    path("health/services/", shared_services_health_check),
    path("", include("apps.common.urls")),
    path("", include("apps.common.ai.urls")),
    path("", include("apps.institutions.urls")),
    path("", include("apps.users.urls")),
    path("", include("apps.academic.urls")),
    path("", include("apps.students.urls")),
    path("", include("apps.teachers.urls")),
    path("", include("apps.communications.urls")),
    path("", include("apps.subscriptions.urls")),
    path("", include("apps.notes.urls")),
    path("", include("apps.documents.urls")),
    path("", include("apps.attendance.urls")),
    path("", include("apps.exams.urls")),
    path("", include("apps.leaves.urls")),
    path("", include("apps.timetables.urls")),
    path("", include("apps.feedback.urls")),
    path("", include("apps.reports.urls")),
]
