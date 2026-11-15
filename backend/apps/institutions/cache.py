"""Multi-tenant cache key generator adhering to Decision D14."""

import os

from django.conf import settings

from .context import get_current_tenant_id


def build_tenant_cache_key(
    domain: str,
    identifier: str,
    tenant_id: int | None = None,
    environment: str | None = None,
) -> str:
    """Build a multi-tenant cache key adhering to Decision D14:
    as:{env}:{tenant_id|global}:{domain}:{identifier}
    """
    env = environment or getattr(settings, "ENVIRONMENT", os.getenv("DJANGO_ENV", "dev"))
    if tenant_id is None:
        tenant_id = get_current_tenant_id()

    tenant_part = str(tenant_id) if tenant_id is not None else "global"
    return f"as:{env}:{tenant_part}:{domain}:{identifier}"
