"""Health check endpoints (liveness and readiness) for Amar School backend.

Specification compliance: D07, D09, D10.
- /health/live: process liveness (no database/network calls, lightweight).
- /health/ready: dependency readiness (verifies PostgreSQL connectivity).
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
    """
    dependencies = {}
    is_ready = True

    # Check primary database connection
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
