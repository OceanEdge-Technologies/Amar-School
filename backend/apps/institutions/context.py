"""Tenant execution context management via thread-safe contextvars."""

import contextlib
from collections.abc import Generator
from contextvars import ContextVar
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    pass

_current_tenant_id: ContextVar[int | None] = ContextVar("current_tenant_id", default=None)
_current_tenant: ContextVar[Any | None] = ContextVar("current_tenant", default=None)


def get_current_tenant_id() -> int | None:
    """Return the ID of the currently active tenant, or None if unscoped."""
    return _current_tenant_id.get()


def get_current_tenant() -> Any | None:
    """Return the currently active Institution instance, or None if unscoped."""
    return _current_tenant.get()


def set_current_tenant(
    tenant_or_id: int | Any | None,
    institution: Any | None = None,
) -> None:
    """Explicitly set the current tenant context.

    Accepts either an Institution instance or an integer ID.
    """
    if tenant_or_id is None:
        _current_tenant_id.set(None)
        _current_tenant.set(None)
        return

    if hasattr(tenant_or_id, "id"):
        _current_tenant_id.set(tenant_or_id.id)
        _current_tenant.set(tenant_or_id)
    else:
        _current_tenant_id.set(int(tenant_or_id))
        _current_tenant.set(institution)


def clear_current_tenant() -> None:
    """Clear the active tenant context for the current execution context."""
    _current_tenant_id.set(None)
    _current_tenant.set(None)


@contextlib.contextmanager
def tenant_context(
    tenant_or_id: int | Any | None,
) -> Generator[int | None, None, None]:
    """Context manager for executing code within an explicit tenant scope.

    Restores the previous tenant context on exit (supporting nesting).
    """
    prev_id = _current_tenant_id.get()
    prev_tenant = _current_tenant.get()

    set_current_tenant(tenant_or_id)
    try:
        yield get_current_tenant_id()
    finally:
        _current_tenant_id.set(prev_id)
        _current_tenant.set(prev_tenant)
