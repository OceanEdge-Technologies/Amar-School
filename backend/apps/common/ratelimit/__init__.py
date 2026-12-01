"""API Rate Limiting and Abuse Protection Service (D14, OCE-76)."""

from .constants import (
    DEFAULT_RATES,
    DIMENSION_ACTION,
    DIMENSION_IP,
    DIMENSION_TENANT,
    DIMENSION_USER,
    GENERIC_THROTTLED_MESSAGE,
    SCOPE_BULK_IMPORT,
    SCOPE_FILE_UPLOAD,
    SCOPE_GLOBAL,
    SCOPE_LOGIN,
    SCOPE_NOTIFICATION,
    SCOPE_OTP_REQUEST,
    SCOPE_OTP_STATUS,
    SCOPE_OTP_VERIFY,
    SCOPE_SMS_DISPATCH,
)
from .decorators import rate_limit
from .exceptions import RateLimitExceededError
from .service import RateLimiter, RateLimitResult, rate_limiter
from .throttling import (
    BaseAbuseThrottle,
    BulkImportRateThrottle,
    FileUploadRateThrottle,
    LoginRateThrottle,
    OTPRateThrottle,
    OTPStatusRateThrottle,
    OTPVerifyRateThrottle,
    ScopedAbuseThrottle,
    SMSDispatchRateThrottle,
)
from .utils import build_rate_limit_key, get_client_ip, parse_rate

__all__ = [
    # Constants & Scopes
    "DEFAULT_RATES",
    "GENERIC_THROTTLED_MESSAGE",
    "SCOPE_GLOBAL",
    "SCOPE_LOGIN",
    "SCOPE_OTP_REQUEST",
    "SCOPE_OTP_VERIFY",
    "SCOPE_OTP_STATUS",
    "SCOPE_FILE_UPLOAD",
    "SCOPE_BULK_IMPORT",
    "SCOPE_SMS_DISPATCH",
    "SCOPE_NOTIFICATION",
    "DIMENSION_IP",
    "DIMENSION_USER",
    "DIMENSION_TENANT",
    "DIMENSION_ACTION",
    # Service & Results
    "RateLimiter",
    "RateLimitResult",
    "rate_limiter",
    # Exceptions
    "RateLimitExceededError",
    # DRF Throttles
    "BaseAbuseThrottle",
    "LoginRateThrottle",
    "OTPRateThrottle",
    "OTPVerifyRateThrottle",
    "OTPStatusRateThrottle",
    "FileUploadRateThrottle",
    "BulkImportRateThrottle",
    "SMSDispatchRateThrottle",
    "ScopedAbuseThrottle",
    # Decorators
    "rate_limit",
    # Utils
    "get_client_ip",
    "parse_rate",
    "build_rate_limit_key",
]
