"""Exceptions for rate limiting and abuse protection subsystem (D14, OCE-76)."""

from rest_framework import status
from rest_framework.exceptions import APIException


class RateLimitExceededError(APIException):
    """Raised when an operation or API request exceeds the configured rate limit threshold.

    Returns HTTP 429 Too Many Requests with retry metadata without leaking
    sensitive account existence details (PRD SEC-006, D08).
    """

    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    default_detail = "Request was throttled. Expected available in {retry_after} seconds."
    default_code = "throttled"

    def __init__(
        self,
        detail: str | None = None,
        retry_after: int = 60,
        scope: str = "default",
        limit: int = 0,
        window: int = 60,
    ):
        self.retry_after = max(1, int(retry_after))
        self.scope = scope
        self.limit = limit
        self.window = window

        formatted_detail = detail or self.default_detail.format(retry_after=self.retry_after)
        super().__init__(detail=formatted_detail)
