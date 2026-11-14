"""Django management command to validate database connectivity and print failure diagnostics."""

import time

from django.core.management.base import BaseCommand, CommandError
from django.db import OperationalError, connections
from django.db.utils import DatabaseError


class Command(BaseCommand):
    help = "Validates database connectivity and outputs diagnostics."

    def add_arguments(self, parser):
        parser.add_argument(
            "--database",
            default="default",
            help="Database alias to check (default: default)",
        )
        parser.add_argument(
            "--wait",
            type=int,
            default=0,
            help="Maximum seconds to wait for database to become available before failing.",
        )
        parser.add_argument(
            "--interval",
            type=float,
            default=1.0,
            help="Seconds to wait between retry attempts when --wait is specified.",
        )

    def handle(self, *args, **options):
        db_alias = options["database"]
        wait_seconds = options["wait"]
        interval = options["interval"]

        if db_alias not in connections:
            raise CommandError(
                f"Database alias '{db_alias}' is not configured in settings.DATABASES."
            )

        conn = connections[db_alias]
        settings_dict = conn.settings_dict
        engine = settings_dict.get("ENGINE", "Unknown")
        name = settings_dict.get("NAME", "Unknown")
        host = settings_dict.get("HOST", "localhost") or "localhost"
        port = settings_dict.get("PORT", "5432") or "default"
        user = settings_dict.get("USER", "Unknown")

        start_time = time.time()
        attempt = 1

        self.stdout.write(
            self.style.NOTICE(
                f"Checking database connection [{db_alias}]: {engine} -> {user}@{host}:{port}/{name}"
            )
        )

        while True:
            try:
                t0 = time.time()
                conn.ensure_connection()
                with conn.cursor() as cursor:
                    cursor.execute("SELECT 1;")
                    cursor.fetchone()
                latency = (time.time() - t0) * 1000

                self.stdout.write(
                    self.style.SUCCESS(
                        f"Database connection successful! Response time: {latency:.2f}ms "
                        f"({engine} on {host}:{port}/{name})"
                    )
                )
                return

            except (OperationalError, DatabaseError, Exception) as exc:
                elapsed = time.time() - start_time
                if wait_seconds > 0 and elapsed < wait_seconds:
                    self.stdout.write(
                        self.style.WARNING(
                            f"Attempt {attempt} failed ({exc}). Retrying in {interval}s "
                            f"(elapsed: {elapsed:.1f}s / max: {wait_seconds}s)..."
                        )
                    )
                    attempt += 1
                    time.sleep(interval)
                else:
                    self.stderr.write(
                        self.style.ERROR(
                            f"\n[ERROR] Database connection failed for alias '{db_alias}':\n"
                            f"  Error: {exc}\n"
                            f"  Engine: {engine}\n"
                            f"  Host: {host}\n"
                            f"  Port: {port}\n"
                            f"  Database: {name}\n"
                            f"  User: {user}\n\n"
                            "Actionable steps:\n"
                            "  1. Verify the PostgreSQL service is running (e.g., 'docker compose up -d db').\n"
                            "  2. Check DATABASE_URL or POSTGRES_* environment variables.\n"
                            "  3. Ensure network accessibility and correct credentials."
                        )
                    )
                    raise CommandError(
                        f"Database connection check failed for '{db_alias}'."
                    ) from exc
