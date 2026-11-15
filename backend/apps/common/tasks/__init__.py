"""Background task framework and scheduler foundation (M4.1, OCE-71)."""

from .base import TenantAwareTask
from .decorators import idempotent_task, shared_tenant_task
from .exceptions import (
    TaskDuplicateExecutionError,
    TaskFrameworkError,
    TaskLockError,
    TenantContextMissingError,
)
from .lock import acquire_task_lock
from .models import DeadLetterStatus, DeadLetterTask

__all__ = [
    "DeadLetterStatus",
    "DeadLetterTask",
    "TaskDuplicateExecutionError",
    "TaskFrameworkError",
    "TaskLockError",
    "TenantAwareTask",
    "TenantContextMissingError",
    "acquire_task_lock",
    "idempotent_task",
    "shared_tenant_task",
]
