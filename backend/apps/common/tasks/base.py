"""Base Celery task providing tenant scoping, correlation tracing, idempotency, and dead-letter capture (M4.1, OCE-71)."""

from __future__ import annotations

import inspect
import logging
import traceback
from typing import Any

from celery import Task
from celery.exceptions import SoftTimeLimitExceeded
from django.core.cache import cache

from apps.api.logging import get_current_request_id, set_current_request_id
from apps.common.audit.models import AuditSource
from apps.common.audit.services import record_audit_event, sanitize_audit_payload
from apps.institutions.context import (
    clear_current_tenant,
    get_current_tenant_id,
    set_current_tenant,
)

from .exceptions import TaskDuplicateExecutionError, TenantContextMissingError
from .models import DeadLetterStatus, DeadLetterTask

logger = logging.getLogger("apps.common.tasks")


class TenantAwareTask(Task):
    """Base Celery task enforcing tenant isolation, idempotency, and failure recording."""

    abstract = True

    # Configuration defaults
    tenant_required: bool = True
    idempotent: bool = False
    idempotency_ttl_seconds: int = 86400  # 24 hours
    in_progress_lock_timeout: int = 600  # 10 minutes

    # Bounded retry configuration
    max_retries: int = 5
    default_retry_delay: int = 10
    retry_backoff: bool = True
    retry_jitter: bool = True
    retry_backoff_max: int = 600

    def _filter_task_kwargs(self, kwargs: dict[str, Any]) -> dict[str, Any]:
        """Strip framework-specific metadata kwargs if the underlying task function does not declare them."""
        run_func = getattr(self, "run", None)
        if not run_func or not callable(run_func):
            return kwargs
        try:
            sig = inspect.signature(run_func)
        except (ValueError, TypeError):
            return kwargs

        # If the task function accepts **kwargs (VAR_KEYWORD), pass all kwargs
        if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values()):
            return kwargs

        # Otherwise, filter out special framework kwargs that are NOT declared in sig.parameters
        framework_keys = {"institution_id", "tenant_id", "correlation_id", "idempotency_key"}
        return {k: v for k, v in kwargs.items() if k not in framework_keys or k in sig.parameters}

    def __call__(self, *args: Any, **kwargs: Any) -> Any:
        """Wrap task execution with tenant scoping, correlation tracing, and idempotency handling."""
        request = getattr(self, "request", None)
        headers = getattr(request, "headers", {}) or {}

        prev_tenant_id = get_current_tenant_id()

        # 1. Resolve and enforce correlation / request ID
        correlation_id = headers.get("correlation_id") or kwargs.get("correlation_id")
        if not correlation_id:
            correlation_id = get_current_request_id()
        if not correlation_id or correlation_id == "-":
            correlation_id = getattr(request, "id", None) or "system"
        set_current_request_id(correlation_id)
        self._current_correlation_id = correlation_id

        # 2. Resolve and enforce tenant context
        tenant_id = get_current_tenant_id()
        if tenant_id is None:
            raw_tid = (
                headers.get("tenant_id") or kwargs.get("institution_id") or kwargs.get("tenant_id")
            )
            if raw_tid is not None:
                try:
                    tenant_id = int(raw_tid)
                    set_current_tenant(tenant_id)
                except (ValueError, TypeError):
                    tenant_id = None
        self._current_tenant_id = tenant_id

        if self.tenant_required and tenant_id is None:
            logger.error(
                "Task '%s' requires active tenant context but none was provided.", self.name
            )
            raise TenantContextMissingError(
                f"Task '{self.name}' requires active tenant context, but none was provided."
            )

        # 3. Idempotency verification and lock acquisition
        idempotency_key = headers.get("idempotency_key") or kwargs.get("idempotency_key")
        cache_key = None

        if self.idempotent or idempotency_key:
            if not idempotency_key:
                # Generate fallback key based on task name and arguments
                idempotency_key = f"{self.name}:{hash(str(args) + str(kwargs))}"

            cache_key = f"task:idempotency:{self.name}:{idempotency_key}"
            current_state = cache.get(cache_key)

            if current_state == "COMPLETED":
                logger.info(
                    "Task '%s' with idempotency key '%s' already completed. Skipping.",
                    self.name,
                    idempotency_key,
                )
                return {
                    "status": "skipped",
                    "reason": "idempotent_already_completed",
                    "idempotency_key": idempotency_key,
                }

            if current_state == "IN_PROGRESS":
                logger.warning(
                    "Task '%s' with idempotency key '%s' already in progress.",
                    self.name,
                    idempotency_key,
                )
                raise TaskDuplicateExecutionError(
                    f"Task '{self.name}' with key '{idempotency_key}' is already executing."
                )

            # Mark in progress with safety TTL
            cache.set(cache_key, "IN_PROGRESS", timeout=self.in_progress_lock_timeout)

        try:
            filtered_kwargs = self._filter_task_kwargs(kwargs)
            result = super().__call__(*args, **filtered_kwargs)

            # Mark idempotency completed on success
            if cache_key:
                cache.set(cache_key, "COMPLETED", timeout=self.idempotency_ttl_seconds)

            return result

        except SoftTimeLimitExceeded as exc:
            logger.warning(
                "Soft time limit exceeded for task '%s' [%s]. Cleaning up.",
                self.name,
                getattr(request, "id", "unknown"),
            )
            if cache_key:
                cache.delete(cache_key)
            raise exc

        except Exception as exc:
            # Clear idempotency in-progress lock on failure so retries can proceed
            if cache_key:
                cache.delete(cache_key)
            raise exc

        finally:
            # Ensure worker thread state does not leak to next task
            if prev_tenant_id is not None:
                set_current_tenant(prev_tenant_id)
            else:
                clear_current_tenant()
            set_current_request_id("-")

    def on_failure(
        self, exc: Exception, task_id: str, args: tuple, kwargs: dict, einfo: Any
    ) -> None:
        """Handle fatal task failure or exhausted retries by recording dead-letter failure (OCE-71)."""
        super().on_failure(exc, task_id, args, kwargs, einfo)

        headers = getattr(getattr(self, "request", None), "headers", {}) or {}
        correlation_id = (
            headers.get("correlation_id")
            or kwargs.get("correlation_id")
            or getattr(self, "_current_correlation_id", None)
            or get_current_request_id()
        )
        if not correlation_id or correlation_id == "-":
            correlation_id = task_id or "system"

        tenant_id = (
            headers.get("tenant_id")
            or kwargs.get("institution_id")
            or kwargs.get("tenant_id")
            or getattr(self, "_current_tenant_id", None)
            or get_current_tenant_id()
        )
        institution_instance = None
        if tenant_id is not None:
            try:
                from apps.institutions.models import Institution

                institution_instance = Institution.objects.filter(id=int(tenant_id)).first()
            except Exception:
                pass

        # Scrub sensitive data from logged arguments
        safe_args = sanitize_audit_payload(list(args))
        safe_kwargs = sanitize_audit_payload(dict(kwargs))

        formatted_traceback = einfo.traceback if einfo else traceback.format_exc()

        logger.error(
            "Task '%s' [%s] failed permanently: %s (tenant=%s, req=%s)",
            self.name,
            task_id,
            exc,
            tenant_id,
            correlation_id,
        )

        queue = (
            getattr(getattr(self, "request", None), "delivery_info", {}).get("routing_key")
            or getattr(self, "queue", None)
            or "default"
        )

        try:
            dead_letter = DeadLetterTask.all_objects.create(
                task_id=task_id,
                task_name=self.name,
                queue=queue,
                institution=institution_instance,
                correlation_id=correlation_id,
                args=safe_args,
                kwargs=safe_kwargs,
                exception_class=exc.__class__.__name__,
                error_message=str(exc),
                traceback=formatted_traceback,
                retry_count=getattr(getattr(self, "request", None), "retries", 0),
                status=DeadLetterStatus.FAILED,
            )

            # Record audit event for dead-letter capture
            record_audit_event(
                action_code="task.dead_letter",
                institution=institution_instance,
                actor_user=None,
                entity_type="dead_letter_task",
                entity_id=str(dead_letter.id),
                source=AuditSource.JOB,
                request_id=correlation_id,
                metadata={
                    "task_name": self.name,
                    "task_id": task_id,
                    "exception_class": exc.__class__.__name__,
                    "retry_count": getattr(getattr(self, "request", None), "retries", 0),
                },
            )
        except Exception as db_exc:
            logger.critical(
                "Failed to save DeadLetterTask record for %s [%s]: %s", self.name, task_id, db_exc
            )
