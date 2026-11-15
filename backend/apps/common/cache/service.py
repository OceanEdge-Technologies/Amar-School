"""Tenant-safe Redis Cache Service with Invalidation Contracts and Safe Degradation (D14, OCE-75)."""

from __future__ import annotations

import fnmatch
import logging
import time
from collections.abc import Callable
from typing import Any

from django.core.cache import InvalidCacheBackendError, caches

try:
    from redis.exceptions import RedisError
except ImportError:
    RedisError = type("RedisError", (Exception,), {})

from .constants import DEFAULT_CACHE_TIMEOUT
from .exceptions import SensitiveDataCacheError
from .keys import (
    build_invalidation_pattern,
    build_tenant_cache_key,
    check_sensitive_payload,
    validate_cache_key,
)
from .metrics import CacheMetrics

logger = logging.getLogger("apps.common.cache")


class CacheService:
    """Enterprise multi-tenant cache service adhering to Decision D14.

    Guarantees:
    1. Tenant isolation across all cache operations.
    2. Zero caching of credentials, OTPs, PINs, or private files.
    3. Safe degradation: Redis outages log warnings and fall back gracefully without
       disrupting database writes or web application requests.
    4. Non-blocking pattern invalidation for tenants and domains.
    5. Telemetry metrics tracking hit ratio and outages.
    """

    def __init__(self, backend_alias: str = "default"):
        self.backend_alias = backend_alias
        self.metrics = CacheMetrics()

    @property
    def _backend(self):
        """Retrieve the configured Django cache backend."""
        try:
            return caches[self.backend_alias]
        except InvalidCacheBackendError:
            logger.error(
                "Cache backend '%s' not configured; falling back to default.", self.backend_alias
            )
            return caches["default"]

    # --------------------------------------------------------------------------
    # Core Cache Operations with Safe Degradation
    # --------------------------------------------------------------------------

    def get(self, key: str, default: Any = None) -> Any:
        """Retrieve an item from cache. Returns default on cache miss or Redis outage."""
        validate_cache_key(key)
        try:
            val = self._backend.get(key, default=None)
            if val is not None:
                self.metrics.record_hit()
                return val
            self.metrics.record_miss()
            return default
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during GET '%s': %s", key, exc)
            self.metrics.record_outage()
            return default
        except Exception as exc:
            logger.error("Unexpected error during cache GET '%s': %s", key, exc)
            self.metrics.record_error()
            return default

    def set(self, key: str, value: Any, timeout: int | None = None) -> bool:
        """Store an item in cache. Rejects sensitive data. Returns False on Redis outage."""
        validate_cache_key(key)
        check_sensitive_payload(value)

        ttl = timeout if timeout is not None else DEFAULT_CACHE_TIMEOUT
        try:
            self._backend.set(key, value, timeout=ttl)
            self.metrics.record_set()
            return True
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during SET '%s': %s", key, exc)
            self.metrics.record_outage()
            return False
        except Exception as exc:
            logger.error("Unexpected error during cache SET '%s': %s", key, exc)
            self.metrics.record_error()
            return False

    def delete(self, key: str) -> bool:
        """Delete an item from cache. Returns False on Redis outage."""
        validate_cache_key(key)
        try:
            self._backend.delete(key)
            self.metrics.record_delete()
            return True
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during DELETE '%s': %s", key, exc)
            self.metrics.record_outage()
            return False
        except Exception as exc:
            logger.error("Unexpected error during cache DELETE '%s': %s", key, exc)
            self.metrics.record_error()
            return False

    def get_or_set(
        self,
        key: str,
        default: Any | Callable[[], Any],
        timeout: int | None = None,
    ) -> Any:
        """Fetch value from cache, or evaluate callable, store result, and return it.

        Under Redis outage, transparently computes and returns the value from the callable
        without raising an exception.
        """
        validate_cache_key(key)

        cached_val = self.get(key)
        if cached_val is not None:
            return cached_val

        # Compute fallback value
        val = default() if callable(default) else default

        # Validate and store computed value (non-blocking if set fails)
        try:
            check_sensitive_payload(val)
            self.set(key, val, timeout=timeout)
        except SensitiveDataCacheError:
            raise
        except Exception as exc:
            logger.warning("Failed to store computed value in cache for key '%s': %s", key, exc)

        return val

    def touch(self, key: str, timeout: int | None = None) -> bool:
        """Update the expiration TTL of a cached key."""
        validate_cache_key(key)
        ttl = timeout if timeout is not None else DEFAULT_CACHE_TIMEOUT
        try:
            return bool(self._backend.touch(key, timeout=ttl))
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during TOUCH '%s': %s", key, exc)
            self.metrics.record_outage()
            return False
        except Exception as exc:
            logger.error("Unexpected error during cache TOUCH '%s': %s", key, exc)
            self.metrics.record_error()
            return False

    def exists(self, key: str) -> bool:
        """Check whether a key exists in the cache."""
        validate_cache_key(key)
        try:
            return bool(self._backend.has_key(key))
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during EXISTS '%s': %s", key, exc)
            self.metrics.record_outage()
            return False
        except Exception as exc:
            logger.error("Unexpected error during cache EXISTS '%s': %s", key, exc)
            self.metrics.record_error()
            return False

    def incr(self, key: str, delta: int = 1) -> int | None:
        """Increment a numeric cache value atomically."""
        validate_cache_key(key)
        try:
            return self._backend.incr(key, delta=delta)
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during INCR '%s': %s", key, exc)
            self.metrics.record_outage()
            return None
        except Exception as exc:
            logger.error("Unexpected error during cache INCR '%s': %s", key, exc)
            self.metrics.record_error()
            return None

    def decr(self, key: str, delta: int = 1) -> int | None:
        """Decrement a numeric cache value atomically."""
        validate_cache_key(key)
        try:
            return self._backend.decr(key, delta=delta)
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during DECR '%s': %s", key, exc)
            self.metrics.record_outage()
            return None
        except Exception as exc:
            logger.error("Unexpected error during cache DECR '%s': %s", key, exc)
            self.metrics.record_error()
            return None

    def get_many(self, keys: list[str]) -> dict[str, Any]:
        """Fetch multiple keys at once."""
        for k in keys:
            validate_cache_key(k)
        try:
            results = self._backend.get_many(keys)
            for k in keys:
                if k in results:
                    self.metrics.record_hit()
                else:
                    self.metrics.record_miss()
            return results
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during GET_MANY: %s", exc)
            self.metrics.record_outage()
            return {}
        except Exception as exc:
            logger.error("Unexpected error during cache GET_MANY: %s", exc)
            self.metrics.record_error()
            return {}

    def set_many(self, mapping: dict[str, Any], timeout: int | None = None) -> bool:
        """Store multiple items in cache at once."""
        for k, v in mapping.items():
            validate_cache_key(k)
            check_sensitive_payload(v)

        ttl = timeout if timeout is not None else DEFAULT_CACHE_TIMEOUT
        try:
            self._backend.set_many(mapping, timeout=ttl)
            for _ in mapping:
                self.metrics.record_set()
            return True
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during SET_MANY: %s", exc)
            self.metrics.record_outage()
            return False
        except Exception as exc:
            logger.error("Unexpected error during cache SET_MANY: %s", exc)
            self.metrics.record_error()
            return False

    def delete_many(self, keys: list[str]) -> bool:
        """Delete multiple items from cache at once."""
        for k in keys:
            validate_cache_key(k)
        try:
            self._backend.delete_many(keys)
            for _ in keys:
                self.metrics.record_delete()
            return True
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during DELETE_MANY: %s", exc)
            self.metrics.record_outage()
            return False
        except Exception as exc:
            logger.error("Unexpected error during cache DELETE_MANY: %s", exc)
            self.metrics.record_error()
            return False

    # --------------------------------------------------------------------------
    # Invalidation Contracts
    # --------------------------------------------------------------------------

    def invalidate(
        self,
        domain: str,
        identifier: str,
        tenant_id: int | None = None,
    ) -> bool:
        """Invalidate a specific cache item for a tenant or global domain."""
        key = build_tenant_cache_key(domain, identifier, tenant_id=tenant_id)
        return self.delete(key)

    def invalidate_domain(
        self,
        domain: str,
        tenant_id: int | None = None,
    ) -> int:
        """Invalidate all cached keys for a specific domain within a tenant (or global)."""
        pattern = build_invalidation_pattern(domain=domain, tenant_id=tenant_id)
        return self.invalidate_pattern(pattern)

    def invalidate_tenant(self, tenant_id: int) -> int:
        """Invalidate ALL cached keys belonging to a specific tenant."""
        pattern = build_invalidation_pattern(domain=None, tenant_id=tenant_id)
        return self.invalidate_pattern(pattern)

    def invalidate_pattern(self, pattern: str) -> int:
        """Invalidate all keys matching a pattern.

        Uses non-blocking Redis SCAN cursor iteration in production,
        and dictionary key matching in LocMem testing.
        Never blocks the Redis event loop.
        """
        deleted_count = 0
        try:
            # 1. Redis Cache Backend
            backend = self._backend
            raw_client = None
            if hasattr(backend, "_cache"):
                cache_client = backend._cache
                if hasattr(cache_client, "get_client"):
                    raw_client = cache_client.get_client(pattern)

            if raw_client is not None:
                # Format Redis pattern with backend key prefix and version
                redis_pattern = backend.make_key(pattern)
                keys_batch = []
                for key_bytes in raw_client.scan_iter(match=redis_pattern, count=100):
                    keys_batch.append(key_bytes)
                    if len(keys_batch) >= 100:
                        raw_client.delete(*keys_batch)
                        deleted_count += len(keys_batch)
                        keys_batch = []
                if keys_batch:
                    raw_client.delete(*keys_batch)
                    deleted_count += len(keys_batch)

                self.metrics._deletes += deleted_count
                return deleted_count

            # 2. LocMemCache Backend (testing environment)
            if hasattr(backend, "_cache") and isinstance(backend._cache, dict):
                locmem_pattern = backend.make_key(pattern)
                with getattr(backend, "_lock", None) or threading_dummy_lock():
                    matching = [
                        k for k in list(backend._cache.keys()) if fnmatch.fnmatch(k, locmem_pattern)
                    ]
                    for k in matching:
                        backend._delete(k)
                        deleted_count += 1

                self.metrics._deletes += deleted_count
                return deleted_count

            # Fallback for other cache backends: pattern invalidation unsupported
            logger.info(
                "Pattern invalidation '%s' not supported by backend '%s'",
                pattern,
                type(backend).__name__,
            )
            return 0
        except (RedisError, ConnectionError, TimeoutError, OSError) as exc:
            logger.warning("Redis cache outage during invalidate_pattern '%s': %s", pattern, exc)
            self.metrics.record_outage()
            return deleted_count
        except Exception as exc:
            logger.error("Unexpected error during invalidate_pattern '%s': %s", pattern, exc)
            self.metrics.record_error()
            return deleted_count

    # --------------------------------------------------------------------------
    # Diagnostics & Health Probing
    # --------------------------------------------------------------------------

    def ping(self) -> tuple[bool, float, str]:
        """Perform a lightweight ping probe against the cache server.

        Returns (is_healthy, latency_ms, status_message).
        Does NOT expose credentials or host addresses.
        """
        start = time.perf_counter()
        probe_key = "as:dev:global:system:health_probe"
        probe_val = f"ping-{int(start * 1000)}"

        try:
            self._backend.set(probe_key, probe_val, timeout=5)
            retrieved = self._backend.get(probe_key)
            self._backend.delete(probe_key)
            latency_ms = round((time.perf_counter() - start) * 1000, 2)

            if retrieved == probe_val:
                return True, latency_ms, "healthy"
            return False, latency_ms, "probe mismatch"
        except Exception as exc:
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            logger.warning("Cache ping failed (%s ms): %s", latency_ms, exc)
            return False, latency_ms, str(exc)


class threading_dummy_lock:
    """Context manager stub when lock is unavailable."""

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        pass


# Global default instance
cache_service = CacheService("default")


def get_cache_service(alias: str = "default") -> CacheService:
    """Factory helper to obtain a CacheService instance for a specific backend alias."""
    if alias == "default":
        return cache_service
    return CacheService(alias)
