"""Automated tests for background jobs, tenant scoping, idempotency, and dead-letter handling (M4.1, OCE-71)."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from celery.exceptions import SoftTimeLimitExceeded
from django.core.cache import cache
from django.core.management import call_command
from rest_framework import status
from rest_framework.test import APIClient

from apps.api.logging import get_current_request_id, set_current_request_id
from apps.common.audit.models import AuditEvent
from apps.common.tasks import (
    DeadLetterStatus,
    DeadLetterTask,
    TaskDuplicateExecutionError,
    TaskLockError,
    TenantContextMissingError,
    acquire_task_lock,
    idempotent_task,
    shared_tenant_task,
)
from apps.institutions.context import (
    clear_current_tenant,
    get_current_tenant_id,
    tenant_context,
)
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import InstitutionMembership, User, UserRole
from apps.users.tokens import create_access_token


@pytest.fixture
def tasks_test_env(db):
    """Sets up a multi-tenant environment for testing background task execution."""
    school = Institution.objects.create(
        name="Task Test Academy",
        code="tta-001",
        institution_type=InstitutionType.SCHOOL,
    )
    school_other = Institution.objects.create(
        name="Other School",
        code="oth-002",
        institution_type=InstitutionType.SCHOOL,
    )

    head_teacher = User.objects.create_user(
        phone_number="01711222001",
        pin="5829",
        name="Task Head Teacher",
    )
    InstitutionMembership.objects.create(
        institution=school,
        user=head_teacher,
        role=UserRole.HEAD_TEACHER,
    )

    teacher = User.objects.create_user(
        phone_number="01711222002",
        pin="5829",
        name="Task Teacher",
    )
    InstitutionMembership.objects.create(
        institution=school,
        user=teacher,
        role=UserRole.TEACHER,
    )

    student = User.objects.create_user(
        phone_number="01711222003",
        pin="5829",
        name="Task Student",
    )
    InstitutionMembership.objects.create(
        institution=school,
        user=student,
        role=UserRole.STUDENT,
    )

    return {
        "school": school,
        "school_other": school_other,
        "head_teacher": head_teacher,
        "teacher": teacher,
        "student": student,
    }


# Sample tasks for testing
@shared_tenant_task
def sample_tenant_task(self, item_name: str):
    """Sample tenant-scoped background task."""
    tenant_id = get_current_tenant_id()
    req_id = get_current_request_id()
    return {"processed": item_name, "tenant_id": tenant_id, "request_id": req_id}


@shared_tenant_task(tenant_required=False)
def sample_platform_task(self, note: str):
    """Sample platform-wide background task that does not require tenant context."""
    return {"platform_note": note, "tenant_id": get_current_tenant_id()}


@idempotent_task
def sample_idempotent_notification(self, recipient: str, message: str, idempotency_key: str = ""):
    """Sample notification task that must execute at most once."""
    return {"sent_to": recipient, "message": message}


@shared_tenant_task
def failing_sample_task(self, secret_code: str, **kwargs):
    """Task that deliberately fails fatally."""
    raise ValueError(f"Permanent failure for secret_code {secret_code}")


@shared_tenant_task
def soft_timeout_sample_task(self):
    """Task that simulates exceeding the soft time limit."""
    raise SoftTimeLimitExceeded()


@pytest.mark.django_db
class TestTenantAwareTaskScoping:
    def test_task_succeeds_with_active_tenant_context(self, tasks_test_env):
        school = tasks_test_env["school"]
        with tenant_context(school.id):
            result = sample_tenant_task.apply(args=["report_a"]).result
            assert result["processed"] == "report_a"
            assert result["tenant_id"] == school.id

        # Worker context must be clean after execution
        assert get_current_tenant_id() is None

    def test_task_resolves_tenant_from_kwargs(self, tasks_test_env):
        clear_current_tenant()
        school = tasks_test_env["school"]

        result = sample_tenant_task.apply(
            kwargs={"item_name": "report_b", "institution_id": school.id}
        ).result
        assert result["processed"] == "report_b"
        assert result["tenant_id"] == school.id
        assert get_current_tenant_id() is None

    def test_task_raises_error_when_tenant_required_but_missing(self):
        clear_current_tenant()
        with pytest.raises(TenantContextMissingError):
            sample_tenant_task.apply(args=["unscoped_data"], throw=True)

    def test_platform_task_runs_without_tenant(self):
        clear_current_tenant()
        result = sample_platform_task.apply(args=["system_maintenance"]).result
        assert result["platform_note"] == "system_maintenance"
        assert result["tenant_id"] is None


@pytest.mark.django_db
class TestCorrelationIdPropagation:
    def test_correlation_id_propagated_to_task_context(self, tasks_test_env):
        school = tasks_test_env["school"]
        set_current_request_id("corr-trace-12345")

        with tenant_context(school.id):
            result = sample_tenant_task.apply(args=["data_sync"]).result
            assert result["request_id"] == "corr-trace-12345"

        # Worker context clean
        assert get_current_request_id() == "-"


@pytest.mark.django_db
class TestTaskDeduplicationAndIdempotency:
    def test_idempotent_task_executes_once_and_skips_duplicate(self, tasks_test_env):
        school = tasks_test_env["school"]
        cache.clear()

        with tenant_context(school.id):
            # First execution succeeds
            res1 = sample_idempotent_notification.apply(
                kwargs={
                    "recipient": "01711000111",
                    "message": "Payment confirmed",
                    "idempotency_key": "payment-tx-999",
                }
            ).result
            assert res1["sent_to"] == "01711000111"

            # Immediate second execution with identical idempotency key is skipped
            res2 = sample_idempotent_notification.apply(
                kwargs={
                    "recipient": "01711000111",
                    "message": "Payment confirmed",
                    "idempotency_key": "payment-tx-999",
                }
            ).result
            assert res2["status"] == "skipped"
            assert res2["reason"] == "idempotent_already_completed"

    def test_concurrent_execution_with_same_key_raises_error(self, tasks_test_env):
        school = tasks_test_env["school"]
        cache.clear()

        # Simulate task in progress in cache
        task_name = sample_idempotent_notification.name
        cache.set(f"task:idempotency:{task_name}:dup-key-1", "IN_PROGRESS", timeout=60)

        with tenant_context(school.id):
            with pytest.raises(TaskDuplicateExecutionError):
                sample_idempotent_notification.apply(
                    kwargs={
                        "recipient": "01711000222",
                        "message": "Test duplicate",
                        "idempotency_key": "dup-key-1",
                    },
                    throw=True,
                )


@pytest.mark.django_db
class TestDistributedTaskLock:
    def test_acquire_and_release_task_lock(self):
        cache.clear()
        lock_name = "test_outbox_sweeper"

        with acquire_task_lock(lock_name, timeout_seconds=10) as acquired:
            assert acquired is True
            # Concurrent acquisition of same lock raises TaskLockError
            with pytest.raises(TaskLockError):
                with acquire_task_lock(lock_name, timeout_seconds=10):
                    pass

        # Once released, lock can be acquired again
        with acquire_task_lock(lock_name, timeout_seconds=10) as re_acquired:
            assert re_acquired is True


@pytest.mark.django_db
class TestTaskFailureAndDeadLetterCapture:
    def test_fatal_failure_records_dead_letter_and_sanitizes_payload(self, tasks_test_env):
        school = tasks_test_env["school"]
        DeadLetterTask.all_objects.all().delete()
        set_current_request_id("fatal-req-777")

        with tenant_context(school.id):
            # Execute failing task
            res = failing_sample_task.apply(
                kwargs={"secret_code": "my_secret_token_123", "password": "plain_password"},
                throw=False,
            )
            assert res.state == "FAILURE"

        dead_letters = DeadLetterTask.all_objects.filter(task_name=failing_sample_task.name)
        assert dead_letters.exists()
        dl = dead_letters.first()

        assert dl.institution_id == school.id
        assert dl.correlation_id == "fatal-req-777"
        assert dl.exception_class == "ValueError"
        assert dl.status == DeadLetterStatus.FAILED
        assert "Permanent failure" in dl.error_message

        # Verify sensitive arguments are sanitized
        assert "plain_password" not in str(dl.kwargs)
        assert dl.kwargs.get("password") == "[REDACTED]"

        # Verify structured audit event was emitted
        audit = AuditEvent.all_objects.filter(action_code="task.dead_letter").first()
        assert audit is not None
        assert audit.entity_id == str(dl.id)

    def test_soft_time_limit_handling(self, tasks_test_env):
        school = tasks_test_env["school"]
        with tenant_context(school.id):
            with pytest.raises(SoftTimeLimitExceeded):
                soft_timeout_sample_task.apply(throw=True)


@pytest.mark.django_db
class TestDeadLetterTaskAPI:
    def _client_for(self, user, institution):
        client = APIClient()
        token = create_access_token(user)
        client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {token}",
            HTTP_X_INSTITUTION_ID=str(institution.id),
        )
        return client

    def test_head_teacher_can_list_and_inspect_dead_letters(self, tasks_test_env):
        school = tasks_test_env["school"]
        head_teacher = tasks_test_env["head_teacher"]

        dl = DeadLetterTask.all_objects.create(
            task_id="dl-uuid-1",
            task_name="sample.sync_task",
            queue="default",
            institution=school,
            exception_class="RuntimeError",
            error_message="Network connection reset",
        )

        client = self._client_for(head_teacher, school)
        res = client.get(f"/api/v1/institutions/{school.id}/tasks/dead-letters/")
        assert res.status_code == status.HTTP_200_OK
        assert res.data["count"] >= 1
        assert res.data["results"][0]["id"] == str(dl.id)

        # Detail view
        detail_res = client.get(f"/api/v1/institutions/{school.id}/tasks/dead-letters/{dl.id}/")
        assert detail_res.status_code == status.HTTP_200_OK
        assert detail_res.data["error_message"] == "Network connection reset"

    def test_cross_tenant_dead_letter_isolation(self, tasks_test_env):
        school = tasks_test_env["school"]
        school_other = tasks_test_env["school_other"]
        head_teacher = tasks_test_env["head_teacher"]

        dl_other = DeadLetterTask.all_objects.create(
            task_id="dl-other-1",
            task_name="sample.other_task",
            queue="default",
            institution=school_other,
            exception_class="RuntimeError",
            error_message="Other school error",
        )

        client = self._client_for(head_teacher, school)

        # Other school's dead letter does not appear in School A listing
        res = client.get(f"/api/v1/institutions/{school.id}/tasks/dead-letters/")
        ids = [item["id"] for item in res.data["results"]]
        assert str(dl_other.id) not in ids

        # Direct access to other school's dead letter returns 404
        detail_res = client.get(
            f"/api/v1/institutions/{school.id}/tasks/dead-letters/{dl_other.id}/"
        )
        assert detail_res.status_code == status.HTTP_404_NOT_FOUND

    def test_teacher_and_student_denied_access(self, tasks_test_env):
        school = tasks_test_env["school"]
        teacher = tasks_test_env["teacher"]
        student = tasks_test_env["student"]

        client_teacher = self._client_for(teacher, school)
        res_t = client_teacher.get(f"/api/v1/institutions/{school.id}/tasks/dead-letters/")
        assert res_t.status_code == status.HTTP_403_FORBIDDEN

        client_student = self._client_for(student, school)
        res_s = client_student.get(f"/api/v1/institutions/{school.id}/tasks/dead-letters/")
        assert res_s.status_code == status.HTTP_403_FORBIDDEN

    @patch("apps.common.tasks.views.current_app.send_task")
    def test_retry_dead_letter_task(self, mock_send_task, tasks_test_env):
        school = tasks_test_env["school"]
        head_teacher = tasks_test_env["head_teacher"]

        dl = DeadLetterTask.all_objects.create(
            task_id="retry-dl-1",
            task_name="sample.replayed_task",
            queue="default",
            institution=school,
            args=["arg1"],
            kwargs={"key1": "val1"},
            exception_class="RuntimeError",
            error_message="Temporary network hiccup",
        )

        client = self._client_for(head_teacher, school)
        res = client.post(f"/api/v1/institutions/{school.id}/tasks/dead-letters/{dl.id}/retry/")
        assert res.status_code == status.HTTP_200_OK

        dl.refresh_from_db()
        assert dl.status == DeadLetterStatus.RETRYING

        # Verify send_task called with task name and parameters
        mock_send_task.assert_called_once()
        assert mock_send_task.call_args[0][0] == "sample.replayed_task"

        # Verify audit event for task retry
        audit = AuditEvent.all_objects.filter(action_code="task.retried").first()
        assert audit is not None
        assert audit.entity_id == str(dl.id)


class TestCeleryHealthProbes:
    def test_celery_health_live_endpoint_healthy(self):
        client = APIClient()
        response = client.get("/health/celery/")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["check"] == "celery"
        assert data["dependencies"]["broker"] == "healthy"

    def test_api_v1_celery_health_endpoint(self):
        client = APIClient()
        response = client.get("/api/v1/health/celery/")
        assert response.status_code == 200
        assert response.json()["dependencies"]["broker"] == "healthy"

    def test_celery_health_reports_unavailable_on_broker_failure(self):
        client = APIClient()
        with patch("config.celery.app.connection_for_read") as mock_conn:
            mock_conn.side_effect = ConnectionError("Broker unreachable")
            response = client.get("/health/celery/")
            assert response.status_code == 503
            assert response.json()["dependencies"]["broker"] == "unavailable"

    def test_check_celery_management_command(self):
        # Executes without raising exceptions
        call_command("check_celery", timeout=1.0)
