"""Django REST Framework throttle classes integrating with RateLimiter and multi-tenant scoping (OCE-76)."""

from __future__ import annotations

import logging
from typing import Any

from django.conf import settings
from rest_framework.throttling import BaseThrottle

from apps.institutions.context import get_current_tenant_id

from .constants import (
    DEFAULT_RATES,
    SCOPE_BULK_IMPORT,
    SCOPE_FILE_UPLOAD,
    SCOPE_GLOBAL,
    SCOPE_LOGIN,
    SCOPE_OTP_REQUEST,
    SCOPE_OTP_STATUS,
    SCOPE_OTP_VERIFY,
    SCOPE_SMS_DISPATCH,
)
from .service import RateLimitResult, rate_limiter
from .utils import get_client_ip, parse_rate

logger = logging.getLogger("apps.common.ratelimit.throttling")


class BaseAbuseThrottle(BaseThrottle):
    """Base abuse protection throttle for DRF views adhering to Decision D14.

    Computes rate limit dimensions, delegates to central RateLimiter, and
    attaches standard rate limit headers without revealing sensitive account existence.
    """

    scope: str = SCOPE_GLOBAL
    rate: str | None = None

    def __init__(self):
        self._retry_after: int = 0
        self._limit: int = 0
        self._remaining: int = 0
        self._reset_at: int = 0

    def get_rate(self) -> str:
        """Resolve rate limit string from class attribute, settings, or default configuration."""
        if self.rate:
            return self.rate
        rf_rates = getattr(settings, "REST_FRAMEWORK", {}).get("DEFAULT_THROTTLE_RATES", {})
        if self.scope in rf_rates:
            rate_val = rf_rates[self.scope]
            return (
                rate_val.replace("/minute", "/m")
                .replace("/hour", "/h")
                .replace("/day", "/d")
                .replace("/second", "/s")
            )
        return DEFAULT_RATES.get(self.scope, "100/m")

    def get_ident(self, request: Any, view: Any) -> str:
        """Extract dimension identifier (e.g. IP, authenticated user ID)."""
        if request.user and request.user.is_authenticated:
            return f"user:{request.user.id}"
        return f"ip:{get_client_ip(request)}"

    def get_tenant_id(self, request: Any, view: Any) -> int | None:
        """Resolve tenant context for multi-tenant isolation."""
        tenant_id = get_current_tenant_id()
        if tenant_id is not None:
            return tenant_id

        # Check view kwargs for institution_id
        if hasattr(view, "kwargs") and "institution_id" in view.kwargs:
            val = view.kwargs["institution_id"]
            if str(val).isdigit():
                return int(val)

        return None

    def allow_request(self, request: Any, view: Any) -> bool:
        """Determine whether the request is allowed or throttled."""
        rate_str = self.get_rate()
        try:
            limit, window = parse_rate(rate_str)
        except ValueError as exc:
            logger.error("Invalid rate limit configuration '%s': %s", rate_str, exc)
            return True

        ident = self.get_ident(request, view)
        tenant_id = self.get_tenant_id(request, view)

        result: RateLimitResult = rate_limiter.check_rate_limit(
            scope=self.scope,
            identifier=ident,
            limit=limit,
            window=window,
            tenant_id=tenant_id,
        )

        self._limit = result.limit
        self._remaining = result.remaining
        self._retry_after = result.retry_after
        self._reset_at = result.reset_at

        # Attach telemetry data to request for middleware/headers
        if not hasattr(request, "_ratelimit_meta"):
            request._ratelimit_meta = {}
        request._ratelimit_meta[self.scope] = {
            "limit": self._limit,
            "remaining": self._remaining,
            "retry_after": self._retry_after,
            "reset_at": self._reset_at,
        }

        return result.allowed

    def wait(self) -> int | None:
        """Return the number of seconds the client should wait before retrying."""
        return self._retry_after if self._retry_after > 0 else None


class LoginRateThrottle(BaseAbuseThrottle):
    """Abuse protection for authentication login requests (PRD AUTH-005, SEC-006).

    Throttles by both IP address and phone number (if provided in payload).
    Guarantees: An unregistered phone number experiences the exact same throttling
    contract as a registered user, preventing account enumeration.
    """

    scope = SCOPE_LOGIN

    def get_ident(self, request: Any, view: Any) -> str:
        ip = get_client_ip(request)
        phone = ""

        # Extract phone without modifying request.data
        if hasattr(request, "data") and isinstance(request.data, dict):
            raw_phone = request.data.get("phone_number", "")
            # Sanitize phone to digits only
            phone = "".join(filter(str.isdigit, str(raw_phone)))

        if phone:
            return f"ip:{ip}:phone:{phone}"
        return f"ip:{ip}"


class OTPRateThrottle(BaseAbuseThrottle):
    """Rate throttle for SMS OTP requests and verifications (PRD AUTH-003, AUTH-005)."""

    scope = SCOPE_OTP_REQUEST

    def get_ident(self, request: Any, view: Any) -> str:
        ip = get_client_ip(request)
        phone = ""
        if hasattr(request, "data") and isinstance(request.data, dict):
            raw_phone = request.data.get("phone_number", "")
            phone = "".join(filter(str.isdigit, str(raw_phone)))

        if phone:
            return f"ip:{ip}:phone:{phone}"
        return f"ip:{ip}"


class OTPVerifyRateThrottle(BaseAbuseThrottle):
    """Rate throttle for OTP code verification attempts (PRD AUTH-003, AUTH-005)."""

    scope = SCOPE_OTP_VERIFY

    def get_ident(self, request: Any, view: Any) -> str:
        ip = get_client_ip(request)
        phone = ""
        if hasattr(request, "data") and isinstance(request.data, dict):
            raw_phone = request.data.get("phone_number", "")
            phone = "".join(filter(str.isdigit, str(raw_phone)))

        if phone:
            return f"ip:{ip}:phone:{phone}"
        return f"ip:{ip}"


class OTPStatusRateThrottle(BaseAbuseThrottle):
    """Rate throttle for read-only OTP delivery status polling."""

    scope = SCOPE_OTP_STATUS

    def get_ident(self, request: Any, view: Any) -> str:
        ip = get_client_ip(request)
        phone = "".join(filter(str.isdigit, str(request.query_params.get("phone_number", ""))))
        if phone:
            return f"ip:{ip}:phone:{phone}"
        return f"ip:{ip}"


class FileUploadRateThrottle(BaseAbuseThrottle):
    """Rate throttle for file uploads (M4.2, PRD NFR-003)."""

    scope = SCOPE_FILE_UPLOAD

    def get_ident(self, request: Any, view: Any) -> str:
        if request.user and request.user.is_authenticated:
            return f"user:{request.user.id}"
        return f"ip:{get_client_ip(request)}"


class BulkImportRateThrottle(BaseAbuseThrottle):
    """Rate throttle for bulk student/teacher imports (M4.1, PRD DATA-002)."""

    scope = SCOPE_BULK_IMPORT

    def get_ident(self, request: Any, view: Any) -> str:
        tenant_id = self.get_tenant_id(request, view)
        if tenant_id:
            return f"tenant:{tenant_id}"
        return f"ip:{get_client_ip(request)}"


class SMSDispatchRateThrottle(BaseAbuseThrottle):
    """Rate throttle for administrative SMS dispatch (M4.3, PRD NFR-007)."""

    scope = SCOPE_SMS_DISPATCH

    def get_ident(self, request: Any, view: Any) -> str:
        tenant_id = self.get_tenant_id(request, view)
        if tenant_id:
            return f"tenant:{tenant_id}"
        return f"ip:{get_client_ip(request)}"


class ScopedAbuseThrottle(BaseAbuseThrottle):
    """Declarative throttle for views specifying `throttle_scope = '...'`."""

    def __init__(self):
        super().__init__()

    def allow_request(self, request: Any, view: Any) -> bool:
        self.scope = getattr(view, "throttle_scope", SCOPE_GLOBAL)
        return super().allow_request(request, view)
