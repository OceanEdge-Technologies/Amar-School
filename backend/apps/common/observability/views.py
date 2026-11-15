"""Views for shared services health checks and operational indicators (OCE-77)."""

from __future__ import annotations

import logging

from django.http import HttpRequest, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

from apps.api.logging import get_current_request_id

from .constants import STATUS_UNHEALTHY
from .service import observability_service

logger = logging.getLogger("apps.common.observability.views")


@require_GET
@never_cache
def shared_services_health_check(request: HttpRequest) -> JsonResponse:
    """Comprehensive shared services health check probe.

    Endpoint:
    - GET /health/services
    - GET /api/v1/health/services/

    Specification compliance: D14, D26, D27, D28, SEC-001, OCE-77.
    - Inspects database, Celery broker, Celery workers, Redis cache, file storage,
      SMS adapter, notification dispatch, and rate limiting.
    - Returns HTTP 200 for healthy or degraded status (safe degradation).
    - Returns HTTP 503 only when primary database is unhealthy.
    - Strips credentials, connection strings, hostnames, and internal filesystem paths.
    - Includes X-Request-ID correlation header.
    """
    include_metrics = request.GET.get("metrics", "true").lower() in ("true", "1", "yes")

    try:
        worker_timeout = float(request.GET.get("worker_timeout", "1.0"))
    except ValueError:
        worker_timeout = 1.0

    payload = observability_service.get_shared_services_health(
        include_metrics=include_metrics,
        worker_timeout=worker_timeout,
    )

    status_code = 503 if payload.get("status") == STATUS_UNHEALTHY else 200

    response = JsonResponse(payload, status=status_code)

    # Attach correlation ID
    correlation_id = get_current_request_id() or request.headers.get("X-Request-ID")
    if correlation_id:
        response["X-Request-ID"] = correlation_id

    return response
