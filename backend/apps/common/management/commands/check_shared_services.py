"""Management command to inspect shared services operational health and alert status (OCE-77)."""

from __future__ import annotations

import json
import sys

from django.core.management.base import BaseCommand

from apps.common.observability.constants import (
    ALERT_LEVEL_CRITICAL,
    STATUS_HEALTHY,
    STATUS_UNHEALTHY,
)
from apps.common.observability.service import observability_service


class Command(BaseCommand):
    help = "Inspect shared services health probes, queue depths, outbox backlog, and alerts."

    def add_arguments(self, parser):
        parser.add_argument(
            "--strict",
            action="store_true",
            help="Exit with non-zero code if overall status is unhealthy or critical alerts exist.",
        )
        parser.add_argument(
            "--json",
            action="store_true",
            help="Output health and operational signals as formatted JSON.",
        )
        parser.add_argument(
            "--no-metrics",
            action="store_true",
            help="Skip operational metrics collection (fast check).",
        )

    def handle(self, *args, **options):
        strict = options["strict"]
        as_json = options["json"]
        include_metrics = not options["no_metrics"]

        data = observability_service.get_shared_services_health(include_metrics=include_metrics)

        if as_json:
            self.stdout.write(json.dumps(data, indent=2))
            if strict and (
                data["status"] == STATUS_UNHEALTHY
                or any(a.get("level") == ALERT_LEVEL_CRITICAL for a in data.get("alerts", []))
            ):
                sys.exit(1)
            return

        # Human-readable formatted output
        status = data["status"]
        if status == STATUS_HEALTHY:
            status_style = self.style.SUCCESS(f"STATUS: {status.upper()}")
        elif status == STATUS_UNHEALTHY:
            status_style = self.style.ERROR(f"STATUS: {status.upper()}")
        else:
            status_style = self.style.WARNING(f"STATUS: {status.upper()}")

        self.stdout.write("=" * 60)
        self.stdout.write(f"Amar School Shared Services Health - {status_style}")
        self.stdout.write(f"Timestamp: {data['timestamp']}")
        self.stdout.write("=" * 60)

        # 1. Components
        self.stdout.write(self.style.NOTICE("\n[Component Probes]"))
        for comp_name, probe in data.get("probes", {}).items():
            comp_status = probe.get("status", "unknown")
            latency = probe.get("latency_ms")
            latency_str = f" ({latency} ms)" if latency is not None else ""
            error = f" - Error: {probe.get('error')}" if "error" in probe else ""

            if comp_status == STATUS_HEALTHY:
                icon = self.style.SUCCESS("[OK]")
            elif comp_status == STATUS_UNHEALTHY:
                icon = self.style.ERROR("[FAIL]")
            else:
                icon = self.style.WARNING("[WARN]")

            self.stdout.write(f"  {icon} {comp_name:<15}: {comp_status}{latency_str}{error}")

        # 2. Operational Metrics
        if include_metrics and "metrics" in data:
            metrics = data["metrics"]
            self.stdout.write(self.style.NOTICE("\n[Operational Indicators]"))

            # Queues
            queues = metrics.get("queues", {})
            self.stdout.write(
                f"  Queues        : high={queues.get('high_priority', 0)} "
                f"default={queues.get('default', 0)} bulk={queues.get('bulk', 0)} batch={queues.get('batch', 0)}"
            )

            # Outbox
            outbox = metrics.get("outbox", {})
            self.stdout.write(
                f"  Outbox        : pending={outbox.get('pending', 0)} "
                f"processing={outbox.get('processing', 0)} failed={outbox.get('failed', 0)} delivered={outbox.get('delivered_total', 0)}"
            )

            # Dead Letters
            dl = metrics.get("dead_letters", {})
            self.stdout.write(
                f"  Dead Letters  : unresolved={dl.get('unresolved', 0)} "
                f"retrying={dl.get('retrying', 0)} total={dl.get('total', 0)}"
            )

            # SMS & Notifications
            sms = metrics.get("sms", {})
            notifications = metrics.get("notifications", {})
            self.stdout.write(
                f"  SMS Messages  : total={sms.get('total_dispatched', 0)} failed={sms.get('failed', 0)}"
            )
            self.stdout.write(
                f"  Notifications : total={notifications.get('total_deliveries', 0)} "
                f"failed={notifications.get('failed', 0)} skipped={notifications.get('skipped', 0)}"
            )

            # Storage
            storage = metrics.get("storage", {})
            self.stdout.write(
                f"  Stored Files  : active={storage.get('active_files', 0)} total={storage.get('total_files', 0)}"
            )

        # 3. Active Alerts
        alerts = data.get("alerts", [])
        self.stdout.write(self.style.NOTICE(f"\n[Active Alerts ({len(alerts)})]"))
        if not alerts:
            self.stdout.write(self.style.SUCCESS("  No active alerts."))
        else:
            for alert in alerts:
                level = alert.get("level", "INFO")
                component = alert.get("component", "system")
                msg = alert.get("message", "")
                if level == ALERT_LEVEL_CRITICAL:
                    level_style = self.style.ERROR(f"[{level}]")
                else:
                    level_style = self.style.WARNING(f"[{level}]")
                self.stdout.write(f"  {level_style} ({component}): {msg}")

        self.stdout.write("=" * 60)

        # Strict exit
        if strict and (
            data["status"] == STATUS_UNHEALTHY
            or any(a.get("level") == ALERT_LEVEL_CRITICAL for a in alerts)
        ):
            self.stdout.write(self.style.ERROR("\nCheck failed under strict mode."))
            sys.exit(1)
