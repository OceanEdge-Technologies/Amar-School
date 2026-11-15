"""Thread-safe telemetry metrics for cache hits, misses, latency, and degradation (OCE-75)."""

from __future__ import annotations

import threading
from typing import Any


class CacheMetrics:
    """Thread-safe metrics collector for Redis cache operations."""

    def __init__(self):
        self._lock = threading.Lock()
        self._hits: int = 0
        self._misses: int = 0
        self._sets: int = 0
        self._deletes: int = 0
        self._errors: int = 0
        self._outages: int = 0

    def record_hit(self) -> None:
        with self._lock:
            self._hits += 1

    def record_miss(self) -> None:
        with self._lock:
            self._misses += 1

    def record_set(self) -> None:
        with self._lock:
            self._sets += 1

    def record_delete(self) -> None:
        with self._lock:
            self._deletes += 1

    def record_error(self) -> None:
        with self._lock:
            self._errors += 1

    def record_outage(self) -> None:
        with self._lock:
            self._outages += 1

    def get_stats(self) -> dict[str, Any]:
        with self._lock:
            total_reads = self._hits + self._misses
            hit_ratio = round((self._hits / total_reads), 4) if total_reads > 0 else 0.0
            return {
                "hits": self._hits,
                "misses": self._misses,
                "sets": self._sets,
                "deletes": self._deletes,
                "errors": self._errors,
                "outages": self._outages,
                "total_reads": total_reads,
                "hit_ratio": hit_ratio,
            }

    def reset(self) -> None:
        with self._lock:
            self._hits = 0
            self._misses = 0
            self._sets = 0
            self._deletes = 0
            self._errors = 0
            self._outages = 0
