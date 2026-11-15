"""Shared Redis cache subsystem adhering to Decision D14 and Milestone M4.5 (OCE-75)."""

from .constants import (
    DEFAULT_CACHE_TIMEOUT,
    FORBIDDEN_DOMAINS,
    FORBIDDEN_KEY_FRAGMENTS,
    FORBIDDEN_PAYLOAD_KEYS,
    TTL_LONG,
    TTL_MEDIUM,
    TTL_SHORT,
    TTL_STANDARD,
    TTL_VERY_LONG,
    TTL_VERY_SHORT,
)
from .decorators import cached_result, cached_tenant_response
from .exceptions import (
    CacheError,
    CacheKeyValidationError,
    CacheOutageError,
    SensitiveDataCacheError,
)
from .keys import (
    build_invalidation_pattern,
    build_tenant_cache_key,
    check_sensitive_payload,
    validate_cache_key,
)
from .metrics import CacheMetrics
from .service import CacheService, cache_service, get_cache_service

__all__ = [
    # TTL Conventions
    "TTL_VERY_SHORT",
    "TTL_SHORT",
    "TTL_MEDIUM",
    "TTL_STANDARD",
    "TTL_LONG",
    "TTL_VERY_LONG",
    "DEFAULT_CACHE_TIMEOUT",
    # Constraints
    "FORBIDDEN_DOMAINS",
    "FORBIDDEN_KEY_FRAGMENTS",
    "FORBIDDEN_PAYLOAD_KEYS",
    # Exceptions
    "CacheError",
    "SensitiveDataCacheError",
    "CacheKeyValidationError",
    "CacheOutageError",
    # Keys
    "build_tenant_cache_key",
    "validate_cache_key",
    "build_invalidation_pattern",
    "check_sensitive_payload",
    # Service & Metrics
    "CacheService",
    "cache_service",
    "get_cache_service",
    "CacheMetrics",
    # Decorators
    "cached_result",
    "cached_tenant_response",
]
