"""Central service for shared infrastructure observability and operational indicators (OCE-77)."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from .alerts import evaluate_alerts
from .collector import collect_operational_metrics
from .constants import (
    ALERT_LEVEL_CRITICAL,
    STATUS_DEGRADED,
    STATUS_HEALTHY,
    STATUS_UNHEALTHY,
)
from .probes import (
    probe_broker,
    probe_cache,
    probe_database,
    probe_notifications,
    probe_ratelimit,
    probe_sms,
    probe_storage,
    probe_workers,
)


class ObservabilityService:
    """Service for probing shared infrastructure components and collecting operational health signals."""

    _instance: ObservabilityService | None = None

    @classmethod
    def get_instance(cls) -> ObservabilityService:
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def run_all_probes(self) -> dict[str, dict[str, Any]]:
        """Run all component probes and return sanitized health dictionaries."""
        return {
            "database": probe_database(),
            "broker": probe_broker(),
            "workers": probe_workers(),
            "cache": probe_cache(),
            "storage": probe_storage(),
            "sms": probe_sms(),
            "notifications": probe_notifications(),
            "ratelimit": probe_ratelimit(),
        }

    def get_shared_services_health(
        self,
        include_metrics: bool = True,
        worker_timeout: float = 1.0,
    ) -> dict[str, Any]:
        """Aggregate health status, probes, operational indicators, and active alerts.

        Adheres strictly to secrets masking (SEC-001) and safe degradation (D14, D26, D27).
        """
        probes = {
            "database": probe_database(),
            "broker": probe_broker(),
            "workers": probe_workers(timeout=worker_timeout),
            "cache": probe_cache(),
            "storage": probe_storage(),
            "sms": probe_sms(),
            "notifications": probe_notifications(),
            "ratelimit": probe_ratelimit(),
        }

        metrics = collect_operational_metrics() if include_metrics else {}
        alerts = evaluate_alerts(probes=probes, metrics=metrics)

        # Determine overall health status
        # Critical failure: primary database down -> UNHEALTHY
        if probes["database"].get("status") == STATUS_UNHEALTHY:
            overall_status = STATUS_UNHEALTHY
        # Any degraded or unhealthy non-critical component or critical alert -> DEGRADED
        elif any(
            p.get("status") in (STATUS_DEGRADED, STATUS_UNHEALTHY) for p in probes.values()
        ) or any(a.get("level") == ALERT_LEVEL_CRITICAL for a in alerts):
            overall_status = STATUS_DEGRADED
        else:
            overall_status = STATUS_HEALTHY

        components_summary = {k: v.get("status", "unknown") for k, v in probes.items()}

        payload: dict[str, Any] = {
            "status": overall_status,
            "service": "amar-school-backend",
            "timestamp": datetime.now(UTC).isoformat(),
            "components": components_summary,
            "probes": probes,
            "alerts": alerts,
        }

        if include_metrics:
            payload["metrics"] = metrics

        return payload


observability_service = ObservabilityService.get_instance()
