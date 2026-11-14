"""Tests for Celery task context propagation and Outbox tenant integration."""

from unittest.mock import MagicMock

import pytest

from apps.common.outbox.dispatcher import register_outbox_handler
from apps.common.outbox.models import OutboxMessage, OutboxStatus
from apps.common.outbox.tasks import dispatch_outbox_message
from apps.institutions.context import (
    clear_current_tenant,
    get_current_tenant_id,
    tenant_context,
)
from apps.institutions.signals import (
    clear_tenant_context_on_task_postrun,
    propagate_tenant_context_on_publish,
    set_tenant_context_on_task_prerun,
)


class TestCeleryTenantPropagation:
    def test_propagate_tenant_context_on_publish(self):
        clear_current_tenant()
        headers = {}
        with tenant_context(101):
            propagate_tenant_context_on_publish(headers=headers)
            assert headers.get("tenant_id") == 101

    def test_do_not_overwrite_existing_tenant_id_header(self):
        clear_current_tenant()
        headers = {"tenant_id": 999}
        with tenant_context(101):
            propagate_tenant_context_on_publish(headers=headers)
            assert headers.get("tenant_id") == 999

    def test_set_tenant_context_on_prerun_from_headers(self):
        clear_current_tenant()
        task_mock = MagicMock()
        task_mock.request.headers = {"tenant_id": 55}
        task_mock.request.kwargs = {}

        set_tenant_context_on_task_prerun(task=task_mock)
        assert get_current_tenant_id() == 55

        clear_tenant_context_on_task_postrun(task=task_mock)
        assert get_current_tenant_id() is None

    def test_set_tenant_context_on_prerun_from_kwargs(self):
        clear_current_tenant()
        task_mock = MagicMock()
        task_mock.request.headers = {}
        task_mock.request.kwargs = {"institution_id": 77}

        set_tenant_context_on_task_prerun(task=task_mock)
        assert get_current_tenant_id() == 77

        clear_tenant_context_on_task_postrun(task=task_mock)
        assert get_current_tenant_id() is None


@pytest.mark.django_db
class TestOutboxTenantIntegration:
    def test_outbox_dispatch_executes_within_tenant_context(self):
        clear_current_tenant()
        captured_tenant_id = None

        def dummy_event_handler(message):
            nonlocal captured_tenant_id
            captured_tenant_id = get_current_tenant_id()

        register_outbox_handler("test.tenancy.event", dummy_event_handler)

        outbox_msg = OutboxMessage.objects.create(
            institution_id=888,
            event_type="test.tenancy.event",
            payload={"action": "test"},
            idempotency_key="idemp-tenant-test-1",
        )

        dispatch_outbox_message(str(outbox_msg.id))

        outbox_msg.refresh_from_db()
        assert outbox_msg.status == OutboxStatus.DELIVERED
        assert captured_tenant_id == 888
        assert get_current_tenant_id() is None
