"""Exceptions for background task execution, tenant scoping, and idempotency."""

from django.core.exceptions import PermissionDenied


class TaskFrameworkError(Exception):
    """Base exception for all background task framework errors."""


class TenantContextMissingError(TaskFrameworkError, PermissionDenied):
    """Raised when a tenant-scoped task executes without a valid institution context."""


class TaskDuplicateExecutionError(TaskFrameworkError):
    """Raised when an idempotent task is already executing concurrently."""


class TaskLockError(TaskFrameworkError):
    """Raised when a distributed task lock cannot be acquired."""
