"""Central API Rate Limiter and Abuse Protection Service (D14, OCE-76)."""

from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass

from apps.common.cache import cache_service

from .constants import DEFAULT_RATES, GENERIC_THROTTLED_MESSAGE
from .exceptions import RateLimitExceededError
from .utils import build_rate_limit_key, parse_rate

logger = logging.getLogger("apps.common.ratelimit")


@dataclass(frozen=True)
class RateLimitResult:
    """Telemetry and status result for a rate-limit check."""

    allowed: bool
    limit: int
    remaining: int
    current: int
    retry_after: int
    reset_at: int
    scope: str = "default"


class RateLimiter:
    """Enterprise rate limiting engine with multi-tenant scoping and safe Redis degradation."""

    def __init__(self):
        self._local_lock = threading.Lock()
        self._local_fallback: dict[str, tuple[int, float]] = {}

    def check_rate_limit(
        self,
        scope: str,
        identifier: str,
        limit: int,
        window: int,
        tenant_id: int | None = None,
    ) -> RateLimitResult:
        """Check and increment the rate limit for a given scope and identifier.

        Guarantees:
        - Multi-tenant isolation adhering to Decision D14.
        - Privacy: returns consistent metadata without leaking entity existence.
        - Safe degradation: if Redis is unreachable, degrades gracefully without blocking
          legitimate traffic.
        """
        now = time.time()
        key = build_rate_limit_key(scope, identifier, tenant_id=tenant_id)

        try:
            entry = cache_service.get(key)
            if not isinstance(entry, dict) or entry.get("reset_at", 0) <= now:
                # First request in this window
                reset_at = int(now + window)
                new_entry = {"count": 1, "reset_at": reset_at}
                cache_service.set(key, new_entry, timeout=window)
                return RateLimitResult(
                    allowed=True,
                    limit=limit,
                    remaining=max(0, limit - 1),
                    current=1,
                    retry_after=0,
                    reset_at=reset_at,
                    scope=scope,
                )

            current = int(entry.get("count", 0)) + 1
            reset_at = int(entry.get("reset_at", int(now + window)))
            retry_after = max(1, int(reset_at - now))

            if current > limit:
                # Limit exceeded: do not increment past limit + 1
                return RateLimitResult(
                    allowed=False,
                    limit=limit,
                    remaining=0,
                    current=current,
                    retry_after=retry_after,
                    reset_at=reset_at,
                    scope=scope,
                )

            # Valid request under limit: persist updated count
            entry["count"] = current
            remaining_ttl = max(1, int(reset_at - now))
            cache_service.set(key, entry, timeout=remaining_ttl)

            return RateLimitResult(
                allowed=True,
                limit=limit,
                remaining=max(0, limit - current),
                current=current,
                retry_after=0,
                reset_at=reset_at,
                scope=scope,
            )

        except Exception as exc:
            # Safe degradation fallback: log warning and use in-process fallback
            logger.warning("RateLimiter cache error for key '%s': %s. Degrading safely.", key, exc)
            return self._check_in_memory_fallback(key, limit, window, scope, now)

    def _check_in_memory_fallback(
        self,
        key: str,
        limit: int,
        window: int,
        scope: str,
        now: float,
    ) -> RateLimitResult:
        """In-process thread-safe fallback used when Redis is unreachable."""
        with self._local_lock:
            count, reset_at = self._local_fallback.get(key, (0, 0.0))
            if reset_at <= now:
                reset_at = now + window
                self._local_fallback[key] = (1, reset_at)
                return RateLimitResult(
                    allowed=True,
                    limit=limit,
                    remaining=max(0, limit - 1),
                    current=1,
                    retry_after=0,
                    reset_at=int(reset_at),
                    scope=scope,
                )

            count += 1
            retry_after = max(1, int(reset_at - now))
            if count > limit:
                return RateLimitResult(
                    allowed=False,
                    limit=limit,
                    remaining=0,
                    current=count,
                    retry_after=retry_after,
                    reset_at=int(reset_at),
                    scope=scope,
                )

            self._local_fallback[key] = (count, reset_at)
            return RateLimitResult(
                allowed=True,
                limit=limit,
                remaining=max(0, limit - count),
                current=count,
                retry_after=0,
                reset_at=int(reset_at),
                scope=scope,
            )

    def is_rate_limited(
        self,
        scope: str,
        identifier: str,
        rate: str | None = None,
        tenant_id: int | None = None,
    ) -> bool:
        """Helper returning True if rate limit is exceeded, False otherwise."""
        rate_str = rate or DEFAULT_RATES.get(scope, "100/m")
        limit, window = parse_rate(rate_str)
        result = self.check_rate_limit(scope, identifier, limit, window, tenant_id=tenant_id)
        return not result.allowed

    def enforce_rate_limit(
        self,
        scope: str,
        identifier: str,
        rate: str | None = None,
        tenant_id: int | None = None,
        detail: str | None = None,
    ) -> RateLimitResult:
        """Enforce rate limit, raising RateLimitExceededError if breached."""
        rate_str = rate or DEFAULT_RATES.get(scope, "100/m")
        limit, window = parse_rate(rate_str)
        result = self.check_rate_limit(scope, identifier, limit, window, tenant_id=tenant_id)
        if not result.allowed:
            raise RateLimitExceededError(
                detail=detail or GENERIC_THROTTLED_MESSAGE,
                retry_after=result.retry_after,
                scope=scope,
                limit=result.limit,
                window=window,
            )
        return result

    def reset(
        self,
        scope: str,
        identifier: str,
        tenant_id: int | None = None,
    ) -> None:
        """Reset rate limit counter for a given scope and identifier."""
        key = build_rate_limit_key(scope, identifier, tenant_id=tenant_id)
        try:
            cache_service.delete(key)
        except Exception as exc:
            logger.warning("Failed to reset rate limit for key '%s': %s", key, exc)

        with self._local_lock:
            self._local_fallback.pop(key, None)


# Default singleton instance
rate_limiter = RateLimiter()
