"""Rate limit decorators for service methods and view functions (OCE-76)."""

from __future__ import annotations

import functools
from collections.abc import Callable
from typing import Any

from rest_framework.response import Response

from apps.institutions.context import get_current_tenant_id

from .exceptions import RateLimitExceededError
from .service import rate_limiter
from .utils import get_client_ip


def rate_limit(
    rate: str = "60/m",
    scope: str = "custom",
    key: str | Callable[..., str] = "ip",
    detail: str | None = None,
):
    """Decorator to enforce rate limiting on service functions or views.

    Parameters:
    - rate: Limit specification string, e.g. "5/m", "10/s", "100/h".
    - scope: Logical rate limit scope name.
    - key: Dimension resolver: 'ip', 'user', 'tenant', or custom callable `(*args, **kwargs) -> str`.
    - detail: Custom throttle message.
    """

    def decorator(func: Callable[..., Any]) -> Callable[..., Any]:
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            # 1. Resolve identifier
            if callable(key):
                ident = key(*args, **kwargs)
            elif key == "ip":
                request = _find_request_arg(args, kwargs)
                ident = f"ip:{get_client_ip(request)}" if request else "ip:unknown"
            elif key == "user":
                request = _find_request_arg(args, kwargs)
                user = getattr(request, "user", None) if request else None
                ident = (
                    f"user:{user.id}"
                    if user and getattr(user, "is_authenticated", False)
                    else "user:anon"
                )
            elif key == "tenant":
                tenant_id = get_current_tenant_id()
                ident = f"tenant:{tenant_id or 'global'}"
            else:
                ident = str(key)

            tenant_id = get_current_tenant_id()

            # 2. Enforce rate limit
            try:
                rate_limiter.enforce_rate_limit(
                    scope=scope,
                    identifier=ident,
                    rate=rate,
                    tenant_id=tenant_id,
                    detail=detail,
                )
            except RateLimitExceededError as exc:
                # If wrapped function is a view returning Response, return 429 Response
                request = _find_request_arg(args, kwargs)
                if request is not None:
                    response = Response(
                        {"detail": str(exc.detail), "retry_after": exc.retry_after},
                        status=429,
                    )
                    response["Retry-After"] = str(exc.retry_after)
                    return response
                raise

            return func(*args, **kwargs)

        return wrapper

    return decorator


def _find_request_arg(args: tuple, kwargs: dict) -> Any | None:
    """Helper to locate HttpRequest / Request within function arguments."""
    if "request" in kwargs:
        return kwargs["request"]
    for arg in args:
        if hasattr(arg, "META") and hasattr(arg, "method"):
            return arg
    return None
