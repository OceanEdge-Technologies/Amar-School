"""Multi-tenant cache key generator adhering to Decision D14.

Re-exports core multi-tenant key builder from apps.common.cache for backwards compatibility.
"""

from apps.common.cache import build_tenant_cache_key

__all__ = ["build_tenant_cache_key"]
