"""Root URL configuration for Amar School."""

from django.contrib import admin
from django.urls import include, path

from apps.api.health import celery_health_check, liveness_check, readiness_check

urlpatterns = [
    path("admin/", admin.site.urls),
    path("health/live", liveness_check, name="health-live"),
    path("health/live/", liveness_check),
    path("health/ready", readiness_check, name="health-ready"),
    path("health/ready/", readiness_check),
    path("health/celery", celery_health_check, name="health-celery"),
    path("health/celery/", celery_health_check),
    path("api/v1/", include("apps.api.urls", namespace="v1")),
]
