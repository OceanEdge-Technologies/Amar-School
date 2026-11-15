"""Automated test suite for Shared Services Observability and Operational Health (OCE-77).

Specification compliance:
- D14 Multi-Tenant Key Namespacing & Tenant Isolation
- D26 Redis Dual-Role Architecture
- D27 Shared Redis Cache Invalidation & Degradation
- SEC-001 Secrets & Infrastructure Protection
- OCE-77 Acceptance Criteria
"""

from __future__ import annotations

import io
import json
from unittest.mock import MagicMock, patch

import pytest
from django.core.management import call_command
from django.db import OperationalError
from django.test import Client

from apps.common.notifications.models import (
    DeliveryStatus,
    NotificationChannel,
    NotificationDelivery,
    SMSDeliveryStatus,
    SMSMessage,
    SMSPurpose,
)
from apps.common.observability.alerts import evaluate_alerts
from apps.common.observability.collector import collect_operational_metrics
from apps.common.observability.constants import (
    ALERT_LEVEL_CRITICAL,
    ALERT_LEVEL_WARNING,
    STATUS_DEGRADED,
    STATUS_HEALTHY,
    STATUS_UNHEALTHY,
)
from apps.common.observability.probes import (
    probe_broker,
    probe_cache,
    probe_database,
    probe_notifications,
    probe_ratelimit,
    probe_sms,
    probe_storage,
    probe_workers,
)
from apps.common.observability.service import ObservabilityService
from apps.common.outbox.models import OutboxMessage, OutboxStatus
from apps.common.storage.models import FileCategory, StoredFile
from apps.common.tasks.models import DeadLetterStatus, DeadLetterTask
from apps.institutions.models import Institution


@pytest.fixture
def institution(db):
    return Institution.objects.create(
        name="Observability Test Academy",
        code="obs-test-academy",
    )


# ==============================================================================
# 1. Component Health Probes & Secrets Masking
# ==============================================================================


@pytest.mark.django_db
class TestComponentProbes:
    def test_probe_database_success(self):
        result = probe_database()
        assert result["component"] == "database"
        assert result["status"] == STATUS_HEALTHY
        assert "latency_ms" in result
        assert result["engine"] == "postgresql"

    def test_probe_database_failure(self):
        with patch("apps.common.observability.probes.connections") as mock_conn:
            mock_conn.__getitem__.side_effect = OperationalError(
                "connection to server at 'db.internal.lan' failed"
            )
            result = probe_database()
            assert result["component"] == "database"
            assert result["status"] == STATUS_UNHEALTHY
            # Must not leak hostnames or internal credentials
            assert "db.internal.lan" not in result.get("error", "")
            assert result["error"] == "Database connectivity failed"

    def test_probe_broker_success(self):
        with patch("config.celery.app.connection_for_read") as mock_conn:
            mock_conn.return_value.__enter__.return_value.ensure_connection.return_value = True
            result = probe_broker()
            assert result["component"] == "broker"
            assert result["status"] == STATUS_HEALTHY
            assert result["transport"] == "redis"
            assert "routes_configured" in result

    def test_probe_broker_failure_masks_secrets(self):
        with patch("config.celery.app.connection_for_read") as mock_conn:
            mock_conn.side_effect = Exception(
                "redis://default:supersecretpassword@10.0.0.5:6379/0 refused"
            )
            result = probe_broker()
            assert result["component"] == "broker"
            assert result["status"] == STATUS_UNHEALTHY
            assert "supersecretpassword" not in str(result)
            assert "10.0.0.5" not in str(result)
            assert result["error"] == "Task broker connection failed"

    def test_probe_workers_with_active_workers(self):
        with patch("config.celery.app.control.inspect") as mock_inspect:
            mock_inspect.return_value.ping.return_value = {
                "celery@node1.internal": {"ok": "pong"},
                "celery@node2.internal": {"ok": "pong"},
            }
            result = probe_workers()
            assert result["component"] == "workers"
            assert result["status"] == STATUS_HEALTHY
            assert result["active_workers"] == 2
            # Sanitized hostnames must not leak internal node names
            assert "node1.internal" not in str(result["workers"])
            assert result["workers"] == ["worker-1", "worker-2"]

    def test_probe_workers_eager_mode(self, settings):
        settings.CELERY_TASK_ALWAYS_EAGER = True
        with patch("config.celery.app.control.inspect") as mock_inspect:
            mock_inspect.return_value.ping.return_value = None
            result = probe_workers()
            assert result["component"] == "workers"
            assert result["status"] == STATUS_HEALTHY
            assert result["mode"] == "eager_in_process"

    def test_probe_workers_degraded_when_none_responding(self, settings):
        settings.CELERY_TASK_ALWAYS_EAGER = False
        with patch("config.celery.app.control.inspect") as mock_inspect:
            mock_inspect.return_value.ping.return_value = None
            result = probe_workers()
            assert result["component"] == "workers"
            assert result["status"] == STATUS_DEGRADED
            assert result["active_workers"] == 0

    def test_probe_cache_healthy(self):
        with (
            patch("apps.common.cache.cache_service.ping") as mock_ping,
            patch("apps.common.cache.cache_service.metrics.get_stats") as mock_stats,
        ):
            mock_ping.return_value = (True, 1.25, "OK")
            mock_stats.return_value = {"hits": 42, "misses": 8, "hit_ratio": 0.84, "outages": 0}

            result = probe_cache()
            assert result["component"] == "cache"
            assert result["status"] == STATUS_HEALTHY
            assert result["hits"] == 42
            assert result["hit_ratio"] == 0.84

    def test_probe_cache_degraded(self):
        with (
            patch("apps.common.cache.cache_service.ping") as mock_ping,
            patch("apps.common.cache.cache_service.metrics.get_stats") as mock_stats,
        ):
            mock_ping.return_value = (False, 200.0, "TIMEOUT")
            mock_stats.return_value = {"hits": 10, "misses": 5, "hit_ratio": 0.67, "outages": 2}

            result = probe_cache()
            assert result["component"] == "cache"
            assert result["status"] == STATUS_DEGRADED
            assert result["outages"] == 2

    def test_probe_storage_healthy(self, tmp_path, settings):
        settings.PRIVATE_MEDIA_ROOT = str(tmp_path)
        settings.STORAGE_BACKEND_TYPE = "local"
        result = probe_storage()
        assert result["component"] == "storage"
        assert result["status"] == STATUS_HEALTHY
        assert result["accessible"] is True
        # Must not leak filesystem paths
        assert str(tmp_path) not in str(result)

    def test_probe_storage_failure(self):
        with patch("apps.common.storage.factory.get_storage_service") as mock_factory:
            mock_adapter = MagicMock()
            mock_adapter.base_dir.is_dir.return_value = False
            mock_factory.return_value = mock_adapter

            result = probe_storage()
            assert result["component"] == "storage"
            assert result["status"] == STATUS_DEGRADED
            assert result["accessible"] is False

    def test_probe_sms_notifications_and_ratelimit(self):
        sms_res = probe_sms()
        assert sms_res["component"] == "sms"
        assert sms_res["status"] == STATUS_HEALTHY

        notif_res = probe_notifications()
        assert notif_res["component"] == "notifications"
        assert notif_res["status"] == STATUS_HEALTHY
        assert "channels_supported" in notif_res

        rl_res = probe_ratelimit()
        assert rl_res["component"] == "ratelimit"
        assert rl_res["status"] == STATUS_HEALTHY

    def test_probe_workers_exception(self):
        with patch(
            "config.celery.app.control.inspect", side_effect=Exception("Worker inspect failed")
        ):
            res = probe_workers()
            assert res["status"] == STATUS_DEGRADED
            assert res["error"] == "Worker inspection unavailable"

    def test_probe_cache_exception(self):
        with patch("apps.common.cache.cache_service.ping", side_effect=Exception("Cache crashed")):
            res = probe_cache()
            assert res["status"] == STATUS_DEGRADED
            assert res["error"] == "Cache probe error"

    def test_probe_storage_exception(self):
        with patch(
            "apps.common.storage.factory.get_storage_service",
            side_effect=Exception("Disk unmounted"),
        ):
            res = probe_storage()
            assert res["status"] == STATUS_DEGRADED
            assert res["error"] == "Storage accessibility check failed"


# ==============================================================================
# 2. Operational Indicators Collection
# ==============================================================================


@pytest.mark.django_db
class TestOperationalCollector:
    def test_collect_operational_metrics(self, institution):
        # Create sample records
        OutboxMessage.objects.create(
            institution_id=institution.id,
            event_type="test.event",
            idempotency_key="idemp-1",
            status=OutboxStatus.PENDING,
        )
        OutboxMessage.objects.create(
            institution_id=institution.id,
            event_type="test.event",
            idempotency_key="idemp-2",
            status=OutboxStatus.DELIVERED,
        )

        DeadLetterTask.objects.create(
            institution_id=institution.id,
            task_name="test_task",
            task_id="task-uuid-1",
            status=DeadLetterStatus.FAILED,
            correlation_id="corr-1",
        )

        SMSMessage.all_objects.create(
            institution=institution,
            recipient_phone="+8801700000001",
            message_text="Test",
            purpose=SMSPurpose.GENERAL_ANNOUNCEMENT,
            status=SMSDeliveryStatus.DELIVERED,
        )

        NotificationDelivery.all_objects.create(
            institution=institution,
            channel=NotificationChannel.PUSH,
            recipient_target="token123",
            title="Notice",
            body="Content",
            status=DeliveryStatus.DELIVERED,
        )

        StoredFile.all_objects.create(
            institution=institution,
            file_category=FileCategory.GENERAL,
            storage_key="tenants/1/test.png",
            original_filename="test.png",
            detected_mime_type="image/png",
            size_bytes=1024,
            checksum_sha256="abc",
            is_deleted=False,
        )

        metrics = collect_operational_metrics()

        assert metrics["outbox"]["pending"] == 1
        assert metrics["outbox"]["delivered_total"] == 1
        assert metrics["dead_letters"]["unresolved"] == 1
        assert metrics["dead_letters"]["total"] == 1
        assert metrics["sms"]["total_dispatched"] == 1
        assert metrics["notifications"]["total_deliveries"] == 1
        assert metrics["storage"]["active_files"] == 1

    def test_collect_queue_depths_with_live_broker(self, settings):
        settings.CELERY_TASK_ALWAYS_EAGER = False
        with patch("config.celery.app.connection_for_read") as mock_conn:
            mock_channel = MagicMock()
            mock_client = MagicMock()
            mock_client.llen.side_effect = lambda q: {
                "high_priority": 15,
                "default": 30,
                "bulk": 45,
                "batch": 5,
            }.get(q, 0)
            mock_channel.client = mock_client
            mock_conn.return_value.__enter__.return_value.default_channel = mock_channel

            metrics = collect_operational_metrics()
            assert metrics["queues"]["high_priority"] == 15
            assert metrics["queues"]["default"] == 30

    def test_collector_handles_exceptions_gracefully(self):
        with (
            patch(
                "apps.common.outbox.models.OutboxMessage.objects.filter",
                side_effect=Exception("DB error"),
            ),
            patch(
                "apps.common.tasks.models.DeadLetterTask.all_objects.filter",
                side_effect=Exception("DB error"),
            ),
            patch(
                "apps.common.notifications.models.SMSMessage.all_objects.count",
                side_effect=Exception("DB error"),
            ),
            patch(
                "apps.common.notifications.models.NotificationDelivery.all_objects.count",
                side_effect=Exception("DB error"),
            ),
            patch(
                "apps.common.storage.models.StoredFile.all_objects.count",
                side_effect=Exception("DB error"),
            ),
        ):
            metrics = collect_operational_metrics()
            assert metrics["outbox"]["pending"] == 0
            assert metrics["dead_letters"]["unresolved"] == 0
            assert metrics["sms"]["total_dispatched"] == 0
            assert metrics["notifications"]["total_deliveries"] == 0
            assert metrics["storage"]["total_files"] == 0


# ==============================================================================
# 3. Alert Evaluation Engine
# ==============================================================================


class TestAlertEvaluation:
    def test_evaluate_alerts_healthy(self):
        probes = {
            "database": {"status": STATUS_HEALTHY},
            "broker": {"status": STATUS_HEALTHY},
            "workers": {"status": STATUS_HEALTHY},
            "cache": {"status": STATUS_HEALTHY, "outages": 0},
        }
        metrics = {
            "queues": {"high_priority": 10, "default": 20},
            "dead_letters": {"unresolved": 0},
            "outbox": {"pending": 5},
        }
        alerts = evaluate_alerts(probes=probes, metrics=metrics)
        assert len(alerts) == 0

    def test_evaluate_alerts_queue_depth_and_dead_letters(self):
        probes = {
            "database": {"status": STATUS_HEALTHY},
            "cache": {"status": STATUS_HEALTHY, "outages": 0},
        }
        metrics = {
            "queues": {"high_priority": 600, "default": 2500},  # 600 >= warning, 2500 >= critical
            "dead_letters": {"unresolved": 30},  # >= critical (25)
            "outbox": {"pending": 600},  # >= critical (500)
        }
        alerts = evaluate_alerts(probes=probes, metrics=metrics)

        levels = [a["level"] for a in alerts]
        assert ALERT_LEVEL_WARNING in levels
        assert ALERT_LEVEL_CRITICAL in levels

        components = [a["component"] for a in alerts]
        assert "queues" in components
        assert "dead_letters" in components
        assert "outbox" in components

    def test_evaluate_alerts_component_unhealthy(self):
        probes = {
            "database": {"status": STATUS_UNHEALTHY, "error": "Database connectivity failed"},
            "cache": {"status": STATUS_DEGRADED, "message": "Degraded", "outages": 2},
        }
        metrics = {}
        alerts = evaluate_alerts(probes=probes, metrics=metrics)

        db_alert = next(a for a in alerts if a["component"] == "database")
        assert db_alert["level"] == ALERT_LEVEL_CRITICAL

        cache_alert = next(a for a in alerts if a["component"] == "cache")
        assert cache_alert["level"] == ALERT_LEVEL_WARNING

    def test_evaluate_alerts_warning_thresholds(self):
        probes = {
            "database": {"status": STATUS_HEALTHY},
            "cache": {"status": STATUS_HEALTHY, "outages": 2},
        }
        metrics = {
            "queues": {"high_priority": 550},
            "dead_letters": {"unresolved": 8},
            "outbox": {"pending": 150},
        }
        alerts = evaluate_alerts(probes=probes, metrics=metrics)
        assert len(alerts) == 4
        assert all(a["level"] == ALERT_LEVEL_WARNING for a in alerts)


# ==============================================================================
# 4. Service Aggregation & Safe Degradation
# ==============================================================================


@pytest.mark.django_db
class TestObservabilityService:
    def test_service_healthy_state(self):
        service = ObservabilityService()
        with (
            patch.object(service, "run_all_probes") as mock_probes,
            patch("apps.common.observability.service.collect_operational_metrics") as mock_metrics,
        ):
            mock_probes.return_value = {
                "database": {"status": STATUS_HEALTHY},
                "broker": {"status": STATUS_HEALTHY},
                "workers": {"status": STATUS_HEALTHY},
                "cache": {"status": STATUS_HEALTHY, "outages": 0},
                "storage": {"status": STATUS_HEALTHY},
                "sms": {"status": STATUS_HEALTHY},
                "notifications": {"status": STATUS_HEALTHY},
                "ratelimit": {"status": STATUS_HEALTHY},
            }
            mock_metrics.return_value = {"queues": {}, "dead_letters": {}, "outbox": {}}

            with (
                patch(
                    "apps.common.observability.service.probe_database",
                    return_value={"status": STATUS_HEALTHY},
                ),
                patch(
                    "apps.common.observability.service.probe_broker",
                    return_value={"status": STATUS_HEALTHY},
                ),
                patch(
                    "apps.common.observability.service.probe_workers",
                    return_value={"status": STATUS_HEALTHY},
                ),
                patch(
                    "apps.common.observability.service.probe_cache",
                    return_value={"status": STATUS_HEALTHY, "outages": 0},
                ),
                patch(
                    "apps.common.observability.service.probe_storage",
                    return_value={"status": STATUS_HEALTHY},
                ),
                patch(
                    "apps.common.observability.service.probe_sms",
                    return_value={"status": STATUS_HEALTHY},
                ),
                patch(
                    "apps.common.observability.service.probe_notifications",
                    return_value={"status": STATUS_HEALTHY},
                ),
                patch(
                    "apps.common.observability.service.probe_ratelimit",
                    return_value={"status": STATUS_HEALTHY},
                ),
            ):
                data = service.get_shared_services_health()
                assert data["status"] == STATUS_HEALTHY
                assert data["service"] == "amar-school-backend"
                assert len(data["alerts"]) == 0

    def test_service_safe_degradation(self):
        """Safe degradation: Worker or Cache outage results in DEGRADED status, not UNHEALTHY."""
        service = ObservabilityService()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_DEGRADED, "error": "No workers"},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_DEGRADED, "error": "Cache down", "outages": 1},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch("apps.common.observability.service.collect_operational_metrics", return_value={}),
        ):
            data = service.get_shared_services_health()
            assert data["status"] == STATUS_DEGRADED
            assert data["components"]["cache"] == STATUS_DEGRADED
            assert data["components"]["workers"] == STATUS_DEGRADED

    def test_service_unhealthy_on_database_down(self):
        """Critical failure: Primary database outage results in UNHEALTHY status."""
        service = ObservabilityService()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_UNHEALTHY, "error": "DB down"},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch("apps.common.observability.service.collect_operational_metrics", return_value={}),
        ):
            data = service.get_shared_services_health()
            assert data["status"] == STATUS_UNHEALTHY

    def test_service_run_all_probes(self):
        service = ObservabilityService.get_instance()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            probes = service.run_all_probes()
            assert "database" in probes
            assert "broker" in probes
            assert "workers" in probes
            assert "cache" in probes
            assert "storage" in probes
            assert "sms" in probes
            assert "notifications" in probes
            assert "ratelimit" in probes


# ==============================================================================
# 5. HTTP Endpoints & Correlation ID Propagation
# ==============================================================================


@pytest.mark.django_db
class TestObservabilityEndpoints:
    def test_health_services_endpoint_healthy(self):
        client = Client()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            response = client.get("/health/services", HTTP_X_REQUEST_ID="trace-req-12345")
            assert response.status_code == 200
            data = response.json()
            assert data["status"] == STATUS_HEALTHY
            assert response["X-Request-ID"] == "trace-req-12345"

    def test_health_services_endpoint_safe_degradation_returns_200(self):
        """Safe degradation: even if Redis cache is down, HTTP status is 200 degraded (D14, D26, D27)."""
        client = Client()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_DEGRADED},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_DEGRADED, "outages": 1},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            response = client.get("/health/services")
            assert response.status_code == 200
            data = response.json()
            assert data["status"] == STATUS_DEGRADED

    def test_health_services_endpoint_database_unhealthy_returns_503(self):
        client = Client()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_UNHEALTHY, "error": "failed"},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            response = client.get("/health/services")
            assert response.status_code == 503
            data = response.json()
            assert data["status"] == STATUS_UNHEALTHY

    def test_health_services_api_v1_alias(self):
        client = Client()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            response = client.get("/api/v1/health/services/")
            assert response.status_code == 200

    def test_health_services_invalid_worker_timeout(self):
        client = Client()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            response = client.get("/health/services?worker_timeout=invalid_num")
            assert response.status_code == 200


# ==============================================================================
# 6. Management Command Tests
# ==============================================================================


@pytest.mark.django_db
class TestCheckSharedServicesCommand:
    def test_check_shared_services_json(self):
        out = io.StringIO()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            call_command("check_shared_services", "--json", stdout=out)
            output = out.getvalue()
            parsed = json.loads(output)
            assert parsed["status"] == STATUS_HEALTHY
            assert parsed["service"] == "amar-school-backend"

    def test_check_shared_services_text_output(self):
        out = io.StringIO()
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            call_command("check_shared_services", stdout=out)
            output = out.getvalue()
            assert "Amar School Shared Services Health" in output
            assert "database" in output
            assert "broker" in output
            assert "cache" in output

    def test_check_shared_services_strict_exit(self):
        with (
            patch(
                "apps.common.observability.service.probe_database",
                return_value={"status": STATUS_UNHEALTHY, "error": "DB failed"},
            ),
            patch(
                "apps.common.observability.service.probe_broker",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_workers",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_cache",
                return_value={"status": STATUS_HEALTHY, "outages": 0},
            ),
            patch(
                "apps.common.observability.service.probe_storage",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_sms",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_notifications",
                return_value={"status": STATUS_HEALTHY},
            ),
            patch(
                "apps.common.observability.service.probe_ratelimit",
                return_value={"status": STATUS_HEALTHY},
            ),
        ):
            with pytest.raises(SystemExit) as exc:
                call_command("check_shared_services", "--strict")
            assert exc.value.code == 1
