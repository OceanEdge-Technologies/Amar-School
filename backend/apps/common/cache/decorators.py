"""Cache decorators for services and API views enforcing multi-tenant isolation (D14, OCE-75)."""

from __future__ import annotations

import functools
import hashlib
import json
from collections.abc import Callable
from typing import Any

from rest_framework.response import Response

from apps.institutions.context import get_current_tenant_id

from .constants import TTL_SHORT, TTL_STANDARD
from .keys import build_tenant_cache_key
from .service import cache_service


def cached_result(
    domain: str,
    identifier: str | Callable[..., str] | None = None,
    timeout: int = TTL_STANDARD,
    tenant_id: int | None = None,
):
    """Decorator to cache function results using tenant-scoped keys.

    Safe degradation: If cache fails or Redis is down, the function executes normally.
    """

    def decorator(func: Callable[..., Any]) -> Callable[..., Any]:
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            # 1. Resolve identifier
            if callable(identifier):
                ident = identifier(*args, **kwargs)
            elif isinstance(identifier, str):
                ident = identifier
            else:
                # Build hash from function name and serialized arguments
                arg_repr = f"{func.__module__}.{func.__qualname__}:{args}:{sorted(kwargs.items())}"
                ident = hashlib.sha256(arg_repr.encode()).hexdigest()[:16]

            # 2. Resolve tenant
            resolved_tenant = tenant_id if tenant_id is not None else get_current_tenant_id()

            # 3. Construct key
            cache_key = build_tenant_cache_key(
                domain=domain,
                identifier=ident,
                tenant_id=resolved_tenant,
            )

            # 4. Fetch or compute
            return cache_service.get_or_set(
                cache_key,
                default=lambda: func(*args, **kwargs),
                timeout=timeout,
            )

        return wrapper

    return decorator


def cached_tenant_response(
    timeout: int = TTL_SHORT,
    domain: str = "views",
    key_builder: Callable[..., str] | None = None,
):
    """Decorator for DRF APIView GET methods to cache tenant-specific HTTP responses.

    Sets headers:
    - X-Cache: HIT (served from cache)
    - X-Cache: MISS (computed and cached)
    - X-Cache: BYPASS (cache outage, safe degradation)
    """

    def decorator(view_func: Callable[..., Response]) -> Callable[..., Response]:
        @functools.wraps(view_func)
        def wrapper(view_instance, request, *args, **kwargs):
            # Only cache safe GET requests
            if request.method != "GET":
                return view_func(view_instance, request, *args, **kwargs)

            # 1. Build cache key
            tenant_id = get_current_tenant_id()
            if key_builder:
                ident = key_builder(request, *args, **kwargs)
            else:
                query_str = json.dumps(sorted(request.query_params.items()))
                raw_ident = f"{request.path}:{query_str}"
                ident = hashlib.sha256(raw_ident.encode()).hexdigest()[:16]

            cache_key = build_tenant_cache_key(
                domain=domain,
                identifier=ident,
                tenant_id=tenant_id,
            )

            # 2. Attempt cache fetch
            cached_payload = cache_service.get(cache_key)
            if cached_payload is not None and isinstance(cached_payload, dict):
                response = Response(
                    data=cached_payload.get("data"),
                    status=cached_payload.get("status", 200),
                )
                response["X-Cache"] = "HIT"
                return response

            # 3. Execute view
            response = view_func(view_instance, request, *args, **kwargs)

            # 4. Cache successful 200 OK responses
            if response.status_code == 200 and hasattr(response, "data"):
                payload = {
                    "data": response.data,
                    "status": response.status_code,
                }
                success = cache_service.set(cache_key, payload, timeout=timeout)
                response["X-Cache"] = "MISS" if success else "BYPASS"
            else:
                response["X-Cache"] = "BYPASS"

            return response

        return wrapper

    return decorator
