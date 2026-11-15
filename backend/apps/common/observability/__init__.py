"""Shared services observability package (OCE-77)."""

from .constants import (
    ALERT_LEVEL_CRITICAL,
    ALERT_LEVEL_INFO,
    ALERT_LEVEL_WARNING,
    COMPONENT_BROKER,
    COMPONENT_CACHE,
    COMPONENT_DATABASE,
    COMPONENT_NOTIFICATIONS,
    COMPONENT_RATELIMIT,
    COMPONENT_SMS,
    COMPONENT_STORAGE,
    COMPONENT_WORKERS,
    DEFAULT_ALERT_THRESHOLDS,
    STATUS_DEGRADED,
    STATUS_HEALTHY,
    STATUS_UNHEALTHY,
)
from .service import ObservabilityService, observability_service
from .views import shared_services_health_check

__all__ = [
    "ALERT_LEVEL_CRITICAL",
    "ALERT_LEVEL_INFO",
    "ALERT_LEVEL_WARNING",
    "COMPONENT_BROKER",
    "COMPONENT_CACHE",
    "COMPONENT_DATABASE",
    "COMPONENT_NOTIFICATIONS",
    "COMPONENT_RATELIMIT",
    "COMPONENT_SMS",
    "COMPONENT_STORAGE",
    "COMPONENT_WORKERS",
    "DEFAULT_ALERT_THRESHOLDS",
    "STATUS_DEGRADED",
    "STATUS_HEALTHY",
    "STATUS_UNHEALTHY",
    "ObservabilityService",
    "observability_service",
    "shared_services_health_check",
]
