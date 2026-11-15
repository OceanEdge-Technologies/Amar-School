"""Utility helpers for client IP resolution, rate parsing, and multi-tenant throttle key generation."""

from __future__ import annotations

import re
from typing import Any

from apps.common.cache import build_tenant_cache_key

_RATE_PATTERN = re.compile(r"^(\d+)\/(\d*)([smhd])$")

_UNIT_MULTIPLIERS = {
    "s": 1,
    "m": 60,
    "h": 3600,
    "d": 86400,
}


def get_client_ip(request: Any) -> str:
    """Extract client IP address safely from HTTP request.

    Prefers leftmost IP from HTTP_X_FORWARDED_FOR if behind reverse proxy,
    falling back to REMOTE_ADDR.
    """
    if not hasattr(request, "META"):
        return "127.0.0.1"

    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()

    return request.META.get("REMOTE_ADDR", "127.0.0.1")


def parse_rate(rate_str: str) -> tuple[int, int]:
    """Parse rate limit expression into (limit, window_in_seconds).

    Examples:
    - '5/m'    -> (5, 60)
    - '3/15m'  -> (3, 900)
    - '10/s'   -> (10, 1)
    - '100/h'  -> (100, 3600)
    - '1000/d' -> (1000, 86400)
    """
    clean_rate = str(rate_str).strip().lower()
    match = _RATE_PATTERN.match(clean_rate)
    if not match:
        raise ValueError(
            f"Invalid rate limit format '{rate_str}'. Expected format like '5/m', '10/s', '100/h', or '3/15m'."
        )

    count_str, num_str, unit_str = match.groups()
    count = int(count_str)
    num = int(num_str) if num_str else 1
    multiplier = _UNIT_MULTIPLIERS[unit_str]
    window = num * multiplier

    return count, window


def build_rate_limit_key(
    scope: str,
    identifier: str,
    tenant_id: int | None = None,
) -> str:
    """Build multi-tenant cache key adhering to Decision D14:
    as:{env}:{tenant_id|global}:auth:throttle:{scope}:{identifier}

    Uses approved 'throttle:' prefix under 'auth' domain.
    """
    clean_scope = str(scope).strip().lower()
    clean_ident = str(identifier).strip()
    return build_tenant_cache_key(
        domain="auth",
        identifier=f"throttle:{clean_scope}:{clean_ident}",
        tenant_id=tenant_id,
    )
