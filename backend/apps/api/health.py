"""Health check endpoints (liveness, readiness, celery, and cache) for Amar School backend.

Specification compliance: D07, D09, D10, D14, OCE-71, OCE-75.
- /health/live: process liveness (lightweight, no external network calls).
- /health/ready: dependency readiness (verifies PostgreSQL; reports cache status with safe degradation).
- /health/celery: Celery broker and worker health probe.
- /health/cache: Redis application cache connectivity and latency probe.

Security requirement: Health endpoints must not reveal credentials, database hostnames,
internal topology, or sensitive details.
"""

import logging

from django.db import DatabaseError, OperationalError, connections
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

logger = logging.getLogger("apps.api.health")


@require_GET
@never_cache
def liveness_check(request):
    """Process liveness probe.
    Returns 200 OK if the Python/Django application process is running.
    Does not touch external dependencies.
    """
    return JsonResponse(
        {
            "status": "healthy",
            "service": "amar-school-backend",
            "check": "liveness",
        },
        status=200,
    )


@require_GET
@never_cache
def readiness_check(request):
    """Dependency readiness probe.
    Verifies connectivity to essential dependencies (PostgreSQL).
    Returns 200 OK if dependencies are ready to accept traffic.
    Returns 503 Service Unavailable if any critical dependency is unavailable.
    Does NOT expose connection strings, hosts, credentials, or internal topology.

    Safe Degradation: Redis cache outage reports 'degraded' in dependencies but does
    NOT fail readiness, ensuring primary HTTP traffic and database writes continue safely.
    """
    dependencies = {}
    is_ready = True

    # 1. Check primary database connection (critical)
    try:
        conn = connections["default"]
        conn.ensure_connection()
        with conn.cursor() as cursor:
            cursor.execute("SELECT 1;")
            cursor.fetchone()
        dependencies["database"] = "healthy"
    except (OperationalError, DatabaseError, Exception) as exc:
        logger.error("Readiness check database failure: %s", exc)
        dependencies["database"] = "unavailable"
        is_ready = False

    # 2. Check cache connectivity (safe degradation: outage does not fail web readiness)
    try:
        from apps.common.cache import cache_service

        is_cache_healthy, _, _ = cache_service.ping()
        dependencies["cache"] = "healthy" if is_cache_healthy else "degraded"
    except Exception as exc:
        logger.warning("Readiness check cache probe error: %s", exc)
        dependencies["cache"] = "degraded"

    response_status = 200 if is_ready else 503
    overall_status = "ready" if is_ready else "unhealthy"

    return JsonResponse(
        {
            "status": overall_status,
            "service": "amar-school-backend",
            "dependencies": dependencies,
        },
        status=response_status,
    )


@require_GET
@never_cache
def celery_health_check(request):
    """Celery broker and worker health check probe (M4.1, OCE-71).

    Verifies connection to the Redis task broker without leaking secrets, hosts, or topology.
    Optional query parameter ?check_workers=true inspects active Celery worker responses.
    """
    dependencies = {}
    is_healthy = True

    try:
        from config.celery import app as celery_app

        with celery_app.connection_for_read() as conn:
            conn.ensure_connection(max_retries=1, timeout=2.0)
        dependencies["broker"] = "healthy"
    except Exception as exc:
        logger.error("Celery health check broker failure: %s", exc)
        dependencies["broker"] = "unavailable"
        is_healthy = False

    if request.GET.get("check_workers") == "true":
        try:
            from config.celery import app as celery_app

            inspect = celery_app.control.inspect(timeout=1.0)
            ping_results = inspect.ping() if inspect else None
            if ping_results:
                dependencies["workers"] = f"healthy ({len(ping_results)} active)"
            else:
                dependencies["workers"] = "no workers responding"
        except Exception as exc:
            logger.warning("Celery health check worker ping failed: %s", exc)
            dependencies["workers"] = "unavailable"

    response_status = 200 if is_healthy else 503
    status_label = "healthy" if is_healthy else "unhealthy"

    return JsonResponse(
        {
            "status": status_label,
            "service": "amar-school-backend",
            "check": "celery",
            "dependencies": dependencies,
        },
        status=response_status,
    )


@require_GET
@never_cache
def cache_health_check(request):
    """Redis cache health check probe (M4.5, OCE-75).

    Verifies connection and read/write capability of the Redis application cache (port 6380)
    without revealing credentials, keys, or internal topology.
    Returns 200 OK if cache is healthy.
    Returns 503 Service Unavailable if cache is unreachable.
    """
    try:
        from apps.common.cache import cache_service

        is_healthy, latency_ms, status_label = cache_service.ping()
        metrics = cache_service.metrics.get_stats()

        response_status = 200 if is_healthy else 503
        return JsonResponse(
            {
                "status": "healthy" if is_healthy else "unhealthy",
                "service": "amar-school-backend",
                "check": "cache",
                "latency_ms": latency_ms,
                "metrics": metrics,
            },
            status=response_status,
        )
    except Exception as exc:
        logger.error("Cache health check probe error: %s", exc)
        return JsonResponse(
            {
                "status": "unhealthy",
                "service": "amar-school-backend",
                "check": "cache",
                "error": "Cache probe error",
            },
            status=503,
        )
