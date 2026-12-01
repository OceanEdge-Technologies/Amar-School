"""Probes for individual shared service components without leaking secrets (OCE-77)."""

from __future__ import annotations

import logging
import time
from typing import Any

from django.conf import settings
from django.db import DatabaseError, OperationalError, connections

from apps.common.cache import cache_service
from apps.common.ratelimit import rate_limiter

from .constants import (
    COMPONENT_BROKER,
    COMPONENT_CACHE,
    COMPONENT_DATABASE,
    COMPONENT_NOTIFICATIONS,
    COMPONENT_RATELIMIT,
    COMPONENT_SMS,
    COMPONENT_STORAGE,
    COMPONENT_WORKERS,
    STATUS_DEGRADED,
    STATUS_HEALTHY,
    STATUS_UNHEALTHY,
)

logger = logging.getLogger("apps.common.observability.probes")


def probe_database() -> dict[str, Any]:
    """Inspect primary PostgreSQL database connectivity and execute ping query."""
    start = time.perf_counter()
    try:
        conn = connections["default"]
        conn.ensure_connection()
        with conn.cursor() as cursor:
            cursor.execute("SELECT 1;")
            cursor.fetchone()
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        return {
            "component": COMPONENT_DATABASE,
            "status": STATUS_HEALTHY,
            "latency_ms": latency_ms,
            "engine": "postgresql",
        }
    except (OperationalError, DatabaseError, Exception) as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.error("Database probe failed (%s ms): %s", latency_ms, exc)
        return {
            "component": COMPONENT_DATABASE,
            "status": STATUS_UNHEALTHY,
            "latency_ms": latency_ms,
            "error": "Database connectivity failed",
        }


def probe_broker() -> dict[str, Any]:
    """Inspect Celery task broker (Redis port 6379) connection and queue routes."""
    start = time.perf_counter()
    try:
        from config.celery import app as celery_app

        with celery_app.connection_for_read() as conn:
            conn.ensure_connection(max_retries=1, timeout=2.0)
        latency_ms = round((time.perf_counter() - start) * 1000, 2)

        routes_count = len(celery_app.conf.task_routes or {})
        schedules_count = len(celery_app.conf.beat_schedule or {})

        return {
            "component": COMPONENT_BROKER,
            "status": STATUS_HEALTHY,
            "latency_ms": latency_ms,
            "transport": "redis",
            "routes_configured": routes_count,
            "beat_schedules": schedules_count,
        }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.warning("Broker probe failed (%s ms): %s", latency_ms, exc)
        return {
            "component": COMPONENT_BROKER,
            "status": STATUS_UNHEALTHY,
            "latency_ms": latency_ms,
            "error": "Task broker connection failed",
        }


def probe_workers(timeout: float = 1.0) -> dict[str, Any]:
    """Inspect active Celery workers via control ping."""
    start = time.perf_counter()
    try:
        from config.celery import app as celery_app

        inspect = celery_app.control.inspect(timeout=timeout)
        ping_results = inspect.ping() if inspect else None
        latency_ms = round((time.perf_counter() - start) * 1000, 2)

        if ping_results:
            active_count = len(ping_results)
            # Mask or sanitize hostnames to prevent infrastructure leakage
            sanitized_workers = [f"worker-{idx + 1}" for idx in range(active_count)]
            return {
                "component": COMPONENT_WORKERS,
                "status": STATUS_HEALTHY,
                "latency_ms": latency_ms,
                "active_workers": active_count,
                "workers": sanitized_workers,
            }

        # In testing or local environment, always_eager mode may run without background workers
        if getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False):
            return {
                "component": COMPONENT_WORKERS,
                "status": STATUS_HEALTHY,
                "latency_ms": latency_ms,
                "mode": "eager_in_process",
                "active_workers": 1,
            }

        return {
            "component": COMPONENT_WORKERS,
            "status": STATUS_DEGRADED,
            "latency_ms": latency_ms,
            "active_workers": 0,
            "message": "No active Celery workers responding to ping",
        }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.warning("Worker probe error (%s ms): %s", latency_ms, exc)
        return {
            "component": COMPONENT_WORKERS,
            "status": STATUS_DEGRADED,
            "latency_ms": latency_ms,
            "error": "Worker inspection unavailable",
        }


def probe_cache() -> dict[str, Any]:
    """Inspect Redis application cache (port 6380) connectivity, latency, and hit statistics."""
    try:
        is_healthy, latency_ms, status_label = cache_service.ping()
        metrics = cache_service.metrics.get_stats()

        status = STATUS_HEALTHY if is_healthy else STATUS_DEGRADED
        return {
            "component": COMPONENT_CACHE,
            "status": status,
            "latency_ms": latency_ms,
            "hits": metrics.get("hits", 0),
            "misses": metrics.get("misses", 0),
            "hit_ratio": metrics.get("hit_ratio", 0.0),
            "outages": metrics.get("outages", 0),
        }
    except Exception as exc:
        logger.warning("Cache probe error: %s", exc)
        return {
            "component": COMPONENT_CACHE,
            "status": STATUS_DEGRADED,
            "error": "Cache probe error",
        }


def probe_storage() -> dict[str, Any]:
    """Inspect private file storage accessibility without revealing filesystem paths."""
    start = time.perf_counter()
    backend_type = getattr(settings, "STORAGE_BACKEND_TYPE", "local")

    try:
        import os

        from apps.common.storage.factory import get_storage_service

        adapter = get_storage_service()
        if hasattr(adapter, "base_dir"):
            is_accessible = adapter.base_dir.is_dir() and os.access(adapter.base_dir, os.W_OK)
        else:
            is_accessible = True

        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        return {
            "component": COMPONENT_STORAGE,
            "status": STATUS_HEALTHY if is_accessible else STATUS_DEGRADED,
            "latency_ms": latency_ms,
            "backend_type": backend_type,
            "accessible": is_accessible,
        }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.warning("Storage probe failed (%s ms): %s", latency_ms, exc)
        return {
            "component": COMPONENT_STORAGE,
            "status": STATUS_DEGRADED,
            "latency_ms": latency_ms,
            "backend_type": backend_type,
            "error": "Storage accessibility check failed",
        }


def probe_sms() -> dict[str, Any]:
    """Inspect the effective SMS gateway adapter and delivery subsystem."""
    from apps.common.notifications.factory import get_sms_provider

    provider = get_sms_provider()
    provider_name = getattr(provider, "provider_name", "") or (
        provider.__class__.__name__.lower().replace("provider", "")
    )

    configured = True
    if provider_name == "bulksmsbd":
        configured = bool(
            (getattr(settings, "BULKSMSBD_API_KEY", "") or "").strip()
            and (getattr(settings, "BULKSMSBD_SENDER_ID", "") or "").strip()
            and (getattr(settings, "BULKSMSBD_API_URL", "") or "").strip()
        )

    return {
        "component": COMPONENT_SMS,
        "status": STATUS_HEALTHY if configured else STATUS_DEGRADED,
        "provider_type": provider_name,
        "configured": configured,
        "rate_limiting_active": True,
    }


def probe_notifications() -> dict[str, Any]:
    """Inspect push and email notification dispatchers."""
    email_backend = getattr(settings, "EMAIL_BACKEND_TYPE", "locmem")
    push_provider = getattr(settings, "PUSH_PROVIDER_TYPE", "mock")

    return {
        "component": COMPONENT_NOTIFICATIONS,
        "status": STATUS_HEALTHY,
        "email_backend": email_backend,
        "push_provider": push_provider,
        "channels_supported": ["push", "email", "in_app"],
    }


def probe_ratelimit() -> dict[str, Any]:
    """Inspect rate limiting and abuse-protection subsystem."""
    has_fallback = len(rate_limiter._local_fallback) > 0
    return {
        "component": COMPONENT_RATELIMIT,
        "status": STATUS_HEALTHY,
        "fallback_counters_active": len(rate_limiter._local_fallback),
        "degradation_mode": "local_fallback" if has_fallback else "redis_backed",
    }
