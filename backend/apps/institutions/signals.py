"""Celery signals for automatic multi-tenant context propagation."""

import logging

from celery.signals import before_task_publish, task_postrun, task_prerun

from apps.api.logging import get_current_request_id, set_current_request_id
from apps.institutions.context import (
    clear_current_tenant,
    get_current_tenant_id,
    set_current_tenant,
)

logger = logging.getLogger("apps.institutions.celery")

_task_prev_tenant: dict[str, int | None] = {}


@before_task_publish.connect
def propagate_tenant_context_on_publish(headers=None, **kwargs):
    """Automatically propagate active institution_id and correlation_id in task headers."""
    if headers is None:
        return
    tenant_id = get_current_tenant_id()
    if tenant_id is not None and "tenant_id" not in headers:
        headers["tenant_id"] = tenant_id

    correlation_id = get_current_request_id()
    if correlation_id and correlation_id != "-" and "correlation_id" not in headers:
        headers["correlation_id"] = correlation_id


@task_prerun.connect
def set_tenant_context_on_task_prerun(task=None, **kwargs):
    """Restore the active institution_id and correlation_id before worker execution."""
    if task is None or not hasattr(task, "request"):
        return

    task_id = getattr(task.request, "id", None)
    if task_id:
        _task_prev_tenant[task_id] = get_current_tenant_id()

    tenant_id = None
    if getattr(task.request, "headers", None):
        tenant_id = task.request.headers.get("tenant_id")
    if tenant_id is None and getattr(task.request, "kwargs", None):
        tenant_id = task.request.kwargs.get("institution_id")

    if tenant_id is not None:
        try:
            set_current_tenant(int(tenant_id))
        except (ValueError, TypeError):
            logger.warning("Invalid tenant_id '%s' in Celery task %s", tenant_id, task.name)

    correlation_id = None
    if getattr(task.request, "headers", None):
        correlation_id = task.request.headers.get("correlation_id")
    if not correlation_id and getattr(task.request, "kwargs", None):
        correlation_id = task.request.kwargs.get("correlation_id")
    if not correlation_id:
        existing_req_id = get_current_request_id()
        if existing_req_id and existing_req_id != "-":
            correlation_id = existing_req_id
    if not correlation_id and getattr(task.request, "id", None):
        correlation_id = str(task.request.id)
    if correlation_id:
        set_current_request_id(correlation_id)


@task_postrun.connect
def clear_tenant_context_on_task_postrun(task=None, **kwargs):
    """Ensure worker thread/process tenant context and correlation ID are cleared after task completes."""
    task_id = getattr(getattr(task, "request", None), "id", None)
    prev_tenant = _task_prev_tenant.pop(task_id, None)
    if prev_tenant is not None:
        set_current_tenant(prev_tenant)
    else:
        clear_current_tenant()
    set_current_request_id("-")
