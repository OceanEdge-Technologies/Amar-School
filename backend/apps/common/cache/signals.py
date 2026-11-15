"""Model lifecycle signals for automated cache invalidation (D14, OCE-75)."""

from __future__ import annotations

import logging
from typing import Any

from django.db.models.signals import post_delete, post_save

from .service import cache_service

logger = logging.getLogger("apps.common.cache.signals")


def invalidate_tenant_cache_on_model_change(sender: Any, instance: Any, **kwargs: Any) -> None:
    """Invalidate cached data when a tenant or tenant-scoped entity changes."""
    try:
        # Check if the instance is an Institution
        if hasattr(instance, "code") and hasattr(instance, "institution_type"):
            inst_id = getattr(instance, "id", None)
            if inst_id:
                cache_service.invalidate_tenant(inst_id)
                # Also invalidate global institution lookups
                cache_service.invalidate_domain("institutions", tenant_id=None)
                logger.debug("Invalidated cache for institution %s on change", inst_id)
            return

        # Check if the instance is a TenantScopedModel
        institution_id = getattr(instance, "institution_id", None)
        if institution_id:
            model_domain = getattr(sender._meta, "app_label", "default")
            cache_service.invalidate_domain(domain=model_domain, tenant_id=institution_id)
            logger.debug(
                "Invalidated cache domain '%s' for tenant %s on %s change",
                model_domain,
                institution_id,
                sender.__name__,
            )
    except Exception as exc:
        # Safe degradation: cache invalidation failure must NEVER fail the database transaction
        logger.warning("Cache invalidation signal failed gracefully: %s", exc)


def register_cache_invalidation_signals() -> None:
    """Register cache invalidation signal listeners for core models."""
    from apps.institutions.models import Institution, TenantScopedModel

    post_save.connect(invalidate_tenant_cache_on_model_change, sender=Institution, weak=False)
    post_delete.connect(invalidate_tenant_cache_on_model_change, sender=Institution, weak=False)

    for subclass in TenantScopedModel.__subclasses__():
        post_save.connect(invalidate_tenant_cache_on_model_change, sender=subclass, weak=False)
        post_delete.connect(invalidate_tenant_cache_on_model_change, sender=subclass, weak=False)
