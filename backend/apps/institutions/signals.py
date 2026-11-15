"""Celery signals for automatic multi-tenant context propagation."""

import logging

from celery.signals import before_task_publish, task_postrun, task_prerun

from apps.institutions.context import (
    clear_current_tenant,
    get_current_tenant_id,
    set_current_tenant,
)

logger = logging.getLogger("apps.institutions.celery")


@before_task_publish.connect
def propagate_tenant_context_on_publish(headers=None, **kwargs):
    """Automatically propagate active institution_id in task headers when dispatching tasks."""
    if headers is None:
        return
    tenant_id = get_current_tenant_id()
    if tenant_id is not None and "tenant_id" not in headers:
        headers["tenant_id"] = tenant_id


@task_prerun.connect
def set_tenant_context_on_task_prerun(task=None, **kwargs):
    """Restore the active institution_id from task headers or kwargs before worker execution."""
    if task is None or not hasattr(task, "request"):
        return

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


@task_postrun.connect
def clear_tenant_context_on_task_postrun(task=None, **kwargs):
    """Ensure worker thread/process tenant context is cleared after task completes."""
    clear_current_tenant()
