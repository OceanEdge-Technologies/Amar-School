"""Management command to verify Redis application cache connectivity, operations, and policies (M4.5, OCE-75)."""

from __future__ import annotations

import sys

from django.core.management.base import BaseCommand

from apps.common.cache import (
    SensitiveDataCacheError,
    build_tenant_cache_key,
    cache_service,
)


class Command(BaseCommand):
    help = "Verify Redis application cache connectivity, multi-tenant isolation, and invalidation contracts."

    def add_arguments(self, parser):
        parser.add_argument(
            "--strict",
            action="store_true",
            help="Exit with non-zero code if any cache check fails.",
        )

    def handle(self, *args, **options):
        strict = options["strict"]
        self.stdout.write(self.style.NOTICE("Testing Redis cache connectivity and operations..."))

        # 1. Connectivity Ping
        is_healthy, latency_ms, status_label = cache_service.ping()
        if is_healthy:
            self.stdout.write(
                self.style.SUCCESS(f"[OK] Cache backend is reachable (latency: {latency_ms}ms).")
            )
        else:
            self.stdout.write(
                self.style.ERROR(f"[FAIL] Cache connection failed: {status_label} ({latency_ms}ms)")
            )
            if strict:
                sys.exit(1)

        # 2. Multi-Tenant Key Schema & Set/Get/Delete
        self.stdout.write(self.style.NOTICE("Verifying multi-tenant key operations..."))
        try:
            t1_key = build_tenant_cache_key("system", "probe_t1", tenant_id=999)
            t2_key = build_tenant_cache_key("system", "probe_t2", tenant_id=1000)

            cache_service.set(t1_key, "data-t1", timeout=60)
            cache_service.set(t2_key, "data-t2", timeout=60)

            val1 = cache_service.get(t1_key)
            val2 = cache_service.get(t2_key)

            assert val1 == "data-t1", f"Expected 'data-t1', got {val1}"
            assert val2 == "data-t2", f"Expected 'data-t2', got {val2}"

            # Invalidate tenant 999
            deleted = cache_service.invalidate_tenant(999)
            self.stdout.write(f"  Invalidated {deleted} key(s) for tenant 999.")

            assert cache_service.get(t1_key) is None, "Tenant 999 key was not invalidated!"
            assert (
                cache_service.get(t2_key) == "data-t2"
            ), "Tenant 1000 key was erroneously affected!"

            # Clean up
            cache_service.delete(t2_key)
            self.stdout.write(self.style.SUCCESS("[OK] Multi-tenant isolation verified."))
        except Exception as exc:
            self.stdout.write(
                self.style.ERROR(f"[FAIL] Multi-tenant key verification error: {exc}")
            )
            if strict:
                sys.exit(1)

        # 3. Sensitive Data Caching Prevention
        self.stdout.write(self.style.NOTICE("Verifying sensitive data prevention..."))
        sensitive_rejected = False
        try:
            cache_service.set(
                build_tenant_cache_key("academic", "test_item", tenant_id=999),
                {"student_id": 1, "password": "plaintext_secret"},
            )
        except SensitiveDataCacheError:
            sensitive_rejected = True

        if sensitive_rejected:
            self.stdout.write(
                self.style.SUCCESS("[OK] Sensitive data caching is strictly blocked.")
            )
        else:
            self.stdout.write(
                self.style.ERROR("[FAIL] Security violation: sensitive data was not blocked!")
            )
            if strict:
                sys.exit(1)

        # 4. Metrics Output
        metrics = cache_service.metrics.get_stats()
        self.stdout.write(self.style.NOTICE("Telemetry Metrics:"))
        self.stdout.write(f"  Hits: {metrics['hits']}, Misses: {metrics['misses']}")
        self.stdout.write(f"  Sets: {metrics['sets']}, Deletes: {metrics['deletes']}")
        self.stdout.write(f"  Outages: {metrics['outages']}, Errors: {metrics['errors']}")
        self.stdout.write(f"  Hit Ratio: {metrics['hit_ratio'] * 100:.1f}%")

        self.stdout.write(self.style.SUCCESS("Cache system check completed successfully."))
