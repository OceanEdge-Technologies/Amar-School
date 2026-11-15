"""Constants, component keys, and alert thresholds for Shared Services Observability (OCE-77)."""

from typing import Final

# ------------------------------------------------------------------------------
# Component Identifiers
# ------------------------------------------------------------------------------
COMPONENT_DATABASE: Final = "database"
COMPONENT_BROKER: Final = "broker"
COMPONENT_WORKERS: Final = "workers"
COMPONENT_CACHE: Final = "cache"
COMPONENT_STORAGE: Final = "storage"
COMPONENT_SMS: Final = "sms"
COMPONENT_NOTIFICATIONS: Final = "notifications"
COMPONENT_RATELIMIT: Final = "ratelimit"

# ------------------------------------------------------------------------------
# Health Status Levels
# ------------------------------------------------------------------------------
STATUS_HEALTHY: Final = "healthy"
STATUS_DEGRADED: Final = "degraded"
STATUS_UNHEALTHY: Final = "unhealthy"

# ------------------------------------------------------------------------------
# Alert Severity Levels
# ------------------------------------------------------------------------------
ALERT_LEVEL_INFO: Final = "INFO"
ALERT_LEVEL_WARNING: Final = "WARNING"
ALERT_LEVEL_CRITICAL: Final = "CRITICAL"

# ------------------------------------------------------------------------------
# Default Alert Thresholds
# ------------------------------------------------------------------------------
DEFAULT_ALERT_THRESHOLDS = {
    # Task Queue Depths
    "queue_depth_warning": 500,
    "queue_depth_critical": 2000,
    # Dead Letter Tasks
    "dead_letter_warning": 5,
    "dead_letter_critical": 25,
    # Pending Outbox Backlog
    "outbox_pending_warning": 100,
    "outbox_pending_critical": 500,
    # Cache Outage & Errors
    "cache_outages_warning": 1,
    "cache_outages_critical": 5,
    # Storage Latency & Failure
    "storage_latency_warning_ms": 200.0,
    # Delivery Failures (% over recent window)
    "delivery_failure_rate_warning_pct": 5.0,
    "delivery_failure_rate_critical_pct": 15.0,
}
