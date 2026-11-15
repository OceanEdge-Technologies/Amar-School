"""Decorators for registering tenant-scoped and idempotent background tasks (M4.1, OCE-71)."""

from collections.abc import Callable
from typing import Any

from celery import shared_task

from .base import TenantAwareTask


def shared_tenant_task(*args: Any, **kwargs: Any) -> Callable:
    """Decorator for registering a tenant-aware Celery task.

    Ensures the task inherits from `TenantAwareTask` with tenant enforcement,
    correlation tracing, and dead-letter capture by default.
    """
    kwargs.setdefault("base", TenantAwareTask)
    kwargs.setdefault("tenant_required", True)
    kwargs.setdefault("bind", True)
    return shared_task(*args, **kwargs)


def idempotent_task(*args: Any, **kwargs: Any) -> Callable:
    """Decorator for registering an idempotent Celery task.

    Guarantees at-most-once execution using Redis/cache key tracking.
    """
    kwargs.setdefault("base", TenantAwareTask)
    kwargs.setdefault("idempotent", True)
    kwargs.setdefault("bind", True)
    return shared_task(*args, **kwargs)
