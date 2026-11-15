"""Alert evaluation engine comparing live metrics and probes against configurable thresholds (OCE-77)."""

from __future__ import annotations

from typing import Any

from django.conf import settings

from .constants import (
    ALERT_LEVEL_CRITICAL,
    ALERT_LEVEL_WARNING,
    DEFAULT_ALERT_THRESHOLDS,
    STATUS_DEGRADED,
    STATUS_UNHEALTHY,
)


def evaluate_alerts(
    probes: dict[str, dict[str, Any]],
    metrics: dict[str, Any],
) -> list[dict[str, str]]:
    """Evaluate system metrics and component probes against configured alert thresholds."""
    alerts: list[dict[str, str]] = []

    # 1. Evaluate Component Health Probes
    for component_name, probe_data in probes.items():
        status = probe_data.get("status")
        if status == STATUS_UNHEALTHY:
            alerts.append(
                {
                    "level": ALERT_LEVEL_CRITICAL,
                    "component": component_name,
                    "message": f"Critical service failure on component '{component_name}': {probe_data.get('error', 'unhealthy')}",
                }
            )
        elif status == STATUS_DEGRADED:
            alerts.append(
                {
                    "level": ALERT_LEVEL_WARNING,
                    "component": component_name,
                    "message": f"Component '{component_name}' is degraded: {probe_data.get('message', probe_data.get('error', 'degraded'))}",
                }
            )

    # 2. Evaluate Queue Depths
    thresholds = getattr(settings, "SHARED_SERVICES_ALERT_THRESHOLDS", DEFAULT_ALERT_THRESHOLDS)
    queues = metrics.get("queues", {})
    for queue_name, depth in queues.items():
        if depth >= thresholds.get("queue_depth_critical", 2000):
            alerts.append(
                {
                    "level": ALERT_LEVEL_CRITICAL,
                    "component": "queues",
                    "message": f"Critical queue depth on '{queue_name}' ({depth} pending tasks >= {thresholds.get('queue_depth_critical')})",
                }
            )
        elif depth >= thresholds.get("queue_depth_warning", 500):
            alerts.append(
                {
                    "level": ALERT_LEVEL_WARNING,
                    "component": "queues",
                    "message": f"Elevated queue depth on '{queue_name}' ({depth} pending tasks >= {thresholds.get('queue_depth_warning')})",
                }
            )

    # 3. Evaluate Dead Letter Tasks
    dead_letters = metrics.get("dead_letters", {})
    unresolved_dl = dead_letters.get("unresolved", 0)
    if unresolved_dl >= thresholds.get("dead_letter_critical", 25):
        alerts.append(
            {
                "level": ALERT_LEVEL_CRITICAL,
                "component": "dead_letters",
                "message": f"High unresolved dead letter tasks ({unresolved_dl} >= {thresholds.get('dead_letter_critical')})",
            }
        )
    elif unresolved_dl >= thresholds.get("dead_letter_warning", 5):
        alerts.append(
            {
                "level": ALERT_LEVEL_WARNING,
                "component": "dead_letters",
                "message": f"Unresolved dead letter tasks require attention ({unresolved_dl} >= {thresholds.get('dead_letter_warning')})",
            }
        )

    # 4. Evaluate Outbox Pending Backlog
    outbox = metrics.get("outbox", {})
    pending_outbox = outbox.get("pending", 0)
    if pending_outbox >= thresholds.get("outbox_pending_critical", 500):
        alerts.append(
            {
                "level": ALERT_LEVEL_CRITICAL,
                "component": "outbox",
                "message": f"Critical pending outbox backlog ({pending_outbox} messages >= {thresholds.get('outbox_pending_critical')})",
            }
        )
    elif pending_outbox >= thresholds.get("outbox_pending_warning", 100):
        alerts.append(
            {
                "level": ALERT_LEVEL_WARNING,
                "component": "outbox",
                "message": f"Elevated pending outbox backlog ({pending_outbox} messages >= {thresholds.get('outbox_pending_warning')})",
            }
        )

    # 5. Evaluate Cache Outages
    cache_probe = probes.get("cache", {})
    outages = cache_probe.get("outages", 0)
    if outages >= thresholds.get("cache_outages_critical", 5):
        alerts.append(
            {
                "level": ALERT_LEVEL_CRITICAL,
                "component": "cache",
                "message": f"Severe Redis cache outages recorded ({outages} outages >= {thresholds.get('cache_outages_critical')})",
            }
        )
    elif outages >= thresholds.get("cache_outages_warning", 1):
        alerts.append(
            {
                "level": ALERT_LEVEL_WARNING,
                "component": "cache",
                "message": f"Redis cache outages recorded ({outages} outages >= {thresholds.get('cache_outages_warning')})",
            }
        )

    return alerts
