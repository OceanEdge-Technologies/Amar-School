"""Project-wide DRF exception normalization.

Adds a friendly, machine-readable shape for throttled responses so the frontend
can show a localized countdown instead of DRF's generic English detail string.
"""

from __future__ import annotations

from typing import Any

from rest_framework.exceptions import Throttled
from rest_framework.response import Response
from rest_framework.views import exception_handler

from apps.common.ratelimit.exceptions import RateLimitExceededError


def _throttled_response(exc: Any) -> Response:
    if isinstance(exc, Throttled):
        wait = int(getattr(exc, "wait", None) or 60)
    else:
        wait = int(getattr(exc, "retry_after", None) or 60)
    wait = max(1, wait)

    message = (
        "Too many requests. Please wait "
        f"{wait} seconds and try again. If you already received a verification "
        "code, you can still use it."
    )
    response = Response(
        {
            "error": {"code": "RATE_LIMITED", "message": message},
            "detail": message,
            "retry_after": wait,
        },
        status=429,
    )
    response["Retry-After"] = str(wait)
    return response


def api_exception_handler(exc, context):
    """Return DRF's default response, with a friendlier throttling contract."""
    if isinstance(exc, Throttled | RateLimitExceededError):
        return _throttled_response(exc)

    return exception_handler(exc, context)
