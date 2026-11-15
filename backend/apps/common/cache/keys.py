"""Multi-tenant cache key generator, validators, and security enforcement adhering to Decision D14."""

from __future__ import annotations

import os
import re
from typing import Any

from django.conf import settings

from apps.institutions.context import get_current_tenant_id

from .constants import (
    ALLOWED_AUTH_SECURITY_PREFIXES,
    FORBIDDEN_DOMAINS,
    FORBIDDEN_KEY_FRAGMENTS,
    FORBIDDEN_PAYLOAD_KEYS,
)
from .exceptions import CacheKeyValidationError, SensitiveDataCacheError

# Valid domain and identifier pattern: alphanumeric, hyphen, underscore, and dot
_VALID_NAME_PATTERN = re.compile(r"^[a-zA-Z0-9_\-\.]+$")


def validate_domain(domain: str) -> None:
    """Validate that the domain conforms to security rules and approved naming."""
    clean_domain = str(domain).strip().lower()
    if not clean_domain:
        raise CacheKeyValidationError("Cache domain must not be empty.")

    if not _VALID_NAME_PATTERN.match(clean_domain):
        raise CacheKeyValidationError(
            f"Invalid characters in cache domain '{domain}'. Only alphanumeric, '-', '_', and '.' are allowed."
        )

    if clean_domain in FORBIDDEN_DOMAINS:
        raise SensitiveDataCacheError(
            f"Caching data under domain '{domain}' is strictly prohibited for security reasons (PRD SEC-001, SEC-006, OCE-75)."
        )


def validate_identifier(domain: str, identifier: str) -> None:
    """Validate that the identifier conforms to security rules and naming conventions."""
    clean_identifier = str(identifier).strip()
    if not clean_identifier:
        raise CacheKeyValidationError("Cache identifier must not be empty.")

    lower_identifier = clean_identifier.lower()

    # Check forbidden key fragments
    for fragment in FORBIDDEN_KEY_FRAGMENTS:
        if fragment in lower_identifier:
            raise SensitiveDataCacheError(
                f"Cache identifier contains prohibited sensitive fragment '{fragment}'. "
                f"Credentials, OTPs, PINs, and raw files must never be cached."
            )

    # Special handling for auth domain: only specific safe security counters are allowed
    if domain.strip().lower() == "auth":
        is_allowed = any(
            lower_identifier.startswith(prefix) for prefix in ALLOWED_AUTH_SECURITY_PREFIXES
        )
        if not is_allowed:
            raise SensitiveDataCacheError(
                f"Auth domain caching is restricted to rate limiting and security counters: {ALLOWED_AUTH_SECURITY_PREFIXES}"
            )


def build_tenant_cache_key(
    domain: str,
    identifier: str,
    tenant_id: int | None = None,
    environment: str | None = None,
) -> str:
    """Build a multi-tenant cache key adhering to Decision D14:
    as:{env}:{tenant_id|global}:{domain}:{identifier}

    If tenant_id is omitted, attempts to resolve it from the active thread context.
    If no active tenant exists, scopes the key to 'global'.
    Validates domain and identifier against security policies.
    """
    validate_domain(domain)
    validate_identifier(domain, identifier)

    env = environment or getattr(settings, "ENVIRONMENT", os.getenv("DJANGO_ENV", "dev"))
    if tenant_id is None:
        tenant_id = get_current_tenant_id()

    tenant_part = str(tenant_id) if tenant_id is not None else "global"
    return f"as:{env}:{tenant_part}:{domain.strip().lower()}:{identifier.strip()}"


def validate_cache_key(key: str) -> None:
    """Validate that a cache key conforms to the D14 multi-tenant schema and security rules."""
    if not isinstance(key, str) or not key.strip():
        raise CacheKeyValidationError("Cache key must be a non-empty string.")

    parts = key.split(":")
    if len(parts) < 5 or parts[0] != "as":
        raise CacheKeyValidationError(
            f"Cache key '{key}' does not adhere to D14 schema: 'as:{{env}}:{{tenant_id|global}}:{{domain}}:{{identifier}}'."
        )

    domain = parts[3]
    identifier = ":".join(parts[4:])
    validate_domain(domain)
    validate_identifier(domain, identifier)


def build_invalidation_pattern(
    domain: str | None = None,
    tenant_id: int | None = None,
    environment: str | None = None,
) -> str:
    """Build an invalidation scan pattern matching D14 keys:
    - Entire tenant: as:{env}:{tenant_id}:*
    - Specific tenant domain: as:{env}:{tenant_id}:{domain}:*
    - Global domain: as:{env}:global:{domain}:*
    - All global: as:{env}:global:*
    """
    env = environment or getattr(settings, "ENVIRONMENT", os.getenv("DJANGO_ENV", "dev"))
    tenant_part = str(tenant_id) if tenant_id is not None else "global"

    if domain:
        clean_domain = domain.strip().lower()
        return f"as:{env}:{tenant_part}:{clean_domain}:*"
    return f"as:{env}:{tenant_part}:*"


def check_sensitive_payload(val: Any, depth: int = 0) -> None:
    """Recursively inspect a value to prevent caching sensitive credentials, tokens, or private contents."""
    if depth > 4:
        return

    if isinstance(val, dict):
        for k, v in val.items():
            if str(k).lower() in FORBIDDEN_PAYLOAD_KEYS:
                raise SensitiveDataCacheError(
                    f"Payload contains prohibited sensitive key '{k}'. Caching is rejected."
                )
            check_sensitive_payload(v, depth + 1)
    elif isinstance(val, list | tuple | set):
        for item in val:
            check_sensitive_payload(item, depth + 1)
    elif isinstance(val, bytes | bytearray):
        if len(val) > 1024:
            raise SensitiveDataCacheError(
                "Caching large raw binary payloads is prohibited. Use private document storage (PRD NFR-003)."
            )
