"""Management command to verify Celery broker connectivity and worker health (M4.1, OCE-71)."""

from __future__ import annotations

import sys

from django.core.management.base import BaseCommand

from config.celery import app as celery_app


class Command(BaseCommand):
    help = "Verify Celery broker connectivity, active queues, and worker responsiveness."

    def add_arguments(self, parser):
        parser.add_argument(
            "--timeout",
            type=float,
            default=3.0,
            help="Timeout in seconds for broker and worker inspection (default: 3.0s).",
        )
        parser.add_argument(
            "--require-workers",
            action="store_true",
            help="Fail if no active workers respond to the ping.",
        )

    def handle(self, *args, **options):
        timeout = options["timeout"]
        require_workers = options["require_workers"]

        self.stdout.write(self.style.NOTICE("Testing Celery broker connectivity..."))

        # 1. Test Broker Connection
        try:
            with celery_app.connection_for_read() as conn:
                conn.ensure_connection(max_retries=1, timeout=timeout)
            self.stdout.write(self.style.SUCCESS("[OK] Celery broker is reachable."))
        except Exception as exc:
            self.stdout.write(self.style.ERROR(f"[FAIL] Unable to connect to Celery broker: {exc}"))
            sys.exit(1)

        # 2. Inspect Queues and Routes
        self.stdout.write(self.style.NOTICE("Verifying task queue routing..."))
        routes = celery_app.conf.task_routes or {}
        self.stdout.write(f"  Configured task routes: {len(routes)} mappings")
        schedule = celery_app.conf.beat_schedule or {}
        self.stdout.write(f"  Configured beat schedule: {len(schedule)} periodic tasks")

        # 3. Inspect Active Workers
        self.stdout.write(self.style.NOTICE("Inspecting active Celery workers..."))
        try:
            inspect = celery_app.control.inspect(timeout=timeout)
            ping_results = inspect.ping() if inspect else None

            if ping_results:
                worker_count = len(ping_results)
                worker_names = ", ".join(ping_results.keys())
                self.stdout.write(
                    self.style.SUCCESS(f"[OK] {worker_count} worker(s) online: {worker_names}")
                )
            else:
                msg = "[WARN] No Celery workers responded to ping."
                if require_workers:
                    self.stdout.write(self.style.ERROR(msg))
                    sys.exit(1)
                else:
                    self.stdout.write(self.style.WARNING(msg))
        except Exception as exc:
            self.stdout.write(self.style.WARNING(f"[WARN] Worker inspection failed: {exc}"))
            if require_workers:
                sys.exit(1)

        self.stdout.write(self.style.SUCCESS("Celery system check completed successfully."))
