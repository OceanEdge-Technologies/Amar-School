"""Root URL configuration for Amar School."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from apps.api.health import (
    cache_health_check,
    celery_health_check,
    liveness_check,
    readiness_check,
)
from apps.common.observability.views import shared_services_health_check

urlpatterns = [
    path("admin/", admin.site.urls),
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
    path("api/v1/", include("apps.api.urls", namespace="v1")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
