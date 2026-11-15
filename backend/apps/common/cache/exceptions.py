"""Exceptions for Redis cache operations, key validation, and security policies (D14, OCE-75)."""


class CacheError(Exception):
    """Base exception for all caching subsystem errors."""

    pass


class SensitiveDataCacheError(CacheError):
    """Raised when an operation attempts to cache prohibited sensitive data.

    Prohibited items include: credentials, plaintext or hashed passwords/PINs,
    raw OTP codes, secret tokens, or private document contents.
    (PRD SEC-001, SEC-006, OCE-75).
    """

    pass


class CacheKeyValidationError(CacheError):
    """Raised when a cache key violates the approved multi-tenant schema or contains invalid characters."""

    pass


class CacheOutageError(CacheError):
    """Raised when an underlying Redis outage occurs and explicit exception propagation is requested."""

    pass
