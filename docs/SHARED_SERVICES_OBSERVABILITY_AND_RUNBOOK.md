# Shared Services Observability and Operational Runbook (OCE-77)

**Document Reference:** `docs/SHARED_SERVICES_OBSERVABILITY_AND_RUNBOOK.md`  
**Milestone:** Milestone 4: Shared Services (Jobs, Files, SMS, Cache)  
**Related Linear Issues:** `OCE-77`, `OCE-59` (Gate G2c)  
**Architecture Decisions:** `D08`, `D13`, `D14`, `D16`, `D26`, `D27`, `D28`  
**Security Invariant:** Secrets & Infrastructure Masking (`SEC-001`)

---

## 1. Overview & Architecture

Amar School shared infrastructure provides reusable, resilient services across asynchronous background jobs, transactional outbox events, private file storage, SMS delivery, push/email/in-app notifications, Redis caching, and abuse-protection rate limiting.

### Observability Objectives
1. **Holistic Health Inspection:** Centralized monitoring of all core dependencies without leaking secrets, internal credentials, connection strings, or host topologies (`SEC-001`).
2. **Safe Degradation (D14, D26, D27):** Transient outages in caching or background workers must never take down primary HTTP traffic or database writes (`200 OK` with status `degraded`). Only primary PostgreSQL failure triggers `503 Service Unavailable`.
3. **Structured Operational Indicators:** Real-time visibility into queue depths, outbox backlogs, dead-letter tasks, delivery success rates, and file counts.
4. **End-to-End Correlation Tracing:** Preservation of `X-Request-ID` across HTTP requests, Celery task headers, transactional outbox records, and audit events.
5. **Configurable Alerting Engine:** Actionable warning and critical alerts when operational metrics exceed defined thresholds.

---

## 2. Health Check & Diagnostic Endpoints

| Endpoint | Method | Status Codes | Description |
| :--- | :---: | :---: | :--- |
| `/health/live` | `GET` | `200` | Process liveness probe (lightweight, no external I/O). |
| `/health/ready` | `GET` | `200`, `503` | Dependency readiness probe (PostgreSQL primary; reports cache state). |
| `/health/celery` | `GET` | `200`, `503` | Task broker connectivity probe (port 6379) and optional worker ping. |
| `/health/cache` | `GET` | `200`, `503` | Redis application cache probe (port 6380) with latency & hit ratios. |
| `/health/services` | `GET` | `200`, `503` | Comprehensive shared services probe (all components, queues, alerts). |
| `/api/v1/health/services/` | `GET` | `200`, `503` | REST API alias for `/health/services`. |

### Sample Response (`GET /health/services`)

```json
{
  "status": "healthy",
  "service": "amar-school-backend",
  "timestamp": "2026-11-15T17:35:00.000000+00:00",
  "components": {
    "database": "healthy",
    "broker": "healthy",
    "workers": "healthy",
    "cache": "healthy",
    "storage": "healthy",
    "sms": "healthy",
    "notifications": "healthy",
    "ratelimit": "healthy"
  },
  "probes": {
    "database": {
      "component": "database",
      "status": "healthy",
      "latency_ms": 1.25,
      "engine": "postgresql"
    },
    "broker": {
      "component": "broker",
      "status": "healthy",
      "latency_ms": 14.2,
      "transport": "redis",
      "routes_configured": 4,
      "beat_schedules": 2
    },
    "workers": {
      "component": "workers",
      "status": "healthy",
      "latency_ms": 12.5,
      "active_workers": 2,
      "workers": ["worker-1", "worker-2"]
    },
    "cache": {
      "component": "cache",
      "status": "healthy",
      "latency_ms": 1.8,
      "hits": 1420,
      "misses": 85,
      "hit_ratio": 0.94,
      "outages": 0
    },
    "storage": {
      "component": "storage",
      "status": "healthy",
      "latency_ms": 0.45,
      "backend_type": "local",
      "accessible": true
    },
    "sms": {
      "component": "sms",
      "status": "healthy",
      "provider_type": "mock",
      "rate_limiting_active": true
    },
    "notifications": {
      "component": "notifications",
      "status": "healthy",
      "email_backend": "locmem",
      "push_provider": "mock",
      "channels_supported": ["push", "email", "in_app"]
    },
    "ratelimit": {
      "component": "ratelimit",
      "status": "healthy",
      "fallback_counters_active": 0,
      "degradation_mode": "redis_backed"
    }
  },
  "metrics": {
    "queues": {
      "high_priority": 0,
      "default": 12,
      "bulk": 45,
      "batch": 0
    },
    "outbox": {
      "pending": 2,
      "processing": 1,
      "failed": 0,
      "delivered_total": 850
    },
    "dead_letters": {
      "unresolved": 0,
      "retrying": 0,
      "resolved": 14,
      "total": 14
    },
    "sms": {
      "total_dispatched": 120,
      "failed": 0
    },
    "notifications": {
      "total_deliveries": 350,
      "failed": 0,
      "skipped": 4
    },
    "storage": {
      "active_files": 45,
      "total_files": 48
    }
  },
  "alerts": []
}
```

---

## 3. Configurable Alert Thresholds

Alert thresholds are defined in `apps/common/observability/constants.py` and may be customized via `settings.SHARED_SERVICES_ALERT_THRESHOLDS`.

| Indicator | Warning Threshold | Critical Threshold | Action Required |
| :--- | :---: | :---: | :--- |
| **Queue Depth** | `>= 500` pending tasks | `>= 2000` pending tasks | Scale Celery worker replicas or inspect stuck consumers. |
| **Dead-Letter Tasks** | `>= 5` unresolved | `>= 25` unresolved | Triage dead-letter tasks in admin or retry API. |
| **Outbox Backlog** | `>= 100` pending | `>= 500` pending | Verify outbox sweeper Celery Beat schedule or broker connectivity. |
| **Cache Outages** | `>= 1` outage event | `>= 5` outage events | Inspect Redis cache instance (port 6380) memory and network. |
| **Storage Latency** | `>= 200 ms` | `>= 1000 ms` | Inspect local disk I/O or S3 bucket endpoint connectivity. |
| **Delivery Failure Rate**| `>= 5.0%` failures | `>= 15.0%` failures | Check SMS aggregator balance, telco routes, or FCM credentials. |

---

## 4. Operational Runbooks & Failure Modes

### Runbook 1: Primary Database Outage (`UNHEALTHY`, HTTP 503)
- **Symptom:** `/health/services` returns `503 Service Unavailable` with `database: unhealthy`.
- **Impact:** System-wide disruption. Web and background workers cannot execute transactions.
- **Triage Steps:**
  1. Inspect PostgreSQL service status: `docker compose ps db` or `systemctl status postgresql`.
  2. Check PostgreSQL connection limits: verify max active pool connections.
  3. Inspect PostgreSQL logs for disk space exhaustion or lock contention: `docker compose logs --tail=100 db`.
  4. Once restored, verify connectivity via `python manage.py check_shared_services --strict`.

---

### Runbook 2: Redis Cache Layer Outage (`DEGRADED`, HTTP 200)
- **Symptom:** `/health/services` returns `200 OK` with `status: degraded`, `cache: degraded`.
- **Behavior:** Safe degradation operates automatically. Rate limiting falls back to thread-safe local dictionaries; application cache bypasses Redis and queries PostgreSQL directly.
- **Triage Steps:**
  1. Inspect Redis cache container: `docker compose ps redis_cache`.
  2. Verify port 6380: `docker compose exec redis_cache redis-cli -p 6380 ping`.
  3. Check memory limit and maxmemory policy: `redis-cli -p 6380 config get maxmemory-policy` (must be `allkeys-lru`).
  4. Restart Redis cache if unresponsive: `docker compose restart redis_cache`.
  5. Run diagnostic: `python manage.py check_cache --strict`.

---

### Runbook 3: Celery Worker Stoppage or High Queue Depth (`DEGRADED`, HTTP 200)
- **Symptom:** `workers: degraded (0 active)` or warning/critical queue depth alerts on `high_priority` or `default`.
- **Impact:** Asynchronous jobs (SMS dispatch, notifications, background exports) buffer in Redis. Synchronous HTTP responses continue normally.
- **Triage Steps:**
  1. Verify Celery worker processes: `docker compose ps celery_worker`.
  2. Inspect worker logs: `docker compose logs --tail=100 celery_worker`.
  3. Check Celery broker (port 6379): `docker compose exec redis_broker redis-cli -p 6379 ping`.
  4. Scale worker replicas if queue depth is accumulating due to volume:
     ```bash
     docker compose up -d --scale celery_worker=3
     ```
  5. Run diagnostic: `python manage.py check_shared_services`.

---

### Runbook 4: Dead-Letter Task Triage & Replay
- **Symptom:** Alert `High unresolved dead letter tasks (N >= 25)`.
- **Triage Steps:**
  1. Inspect dead-letter tasks via REST API:
     ```bash
     GET /api/v1/institutions/<institution_id>/tasks/dead-letters/?status=FAILED
     ```
  2. Inspect the exception class, error message, stack trace, and correlation ID.
  3. Address the underlying cause (e.g. downstream service outage, schema mismatch).
  4. Trigger a retry for individual dead letters:
     ```bash
     POST /api/v1/institutions/<institution_id>/tasks/dead-letters/<task_uuid>/retry/
     ```
  5. The task status transitions to `RETRYING`, and an `audit.task_retry_initiated` event is recorded.

---

### Runbook 5: Transactional Outbox Backlog Recovery
- **Symptom:** Alert `Elevated pending outbox backlog (N >= 100)`.
- **Triage Steps:**
  1. Verify Celery Beat scheduler is running: `docker compose ps celery_beat`.
  2. Check periodic task execution for `process-outbox-messages-every-30-seconds`.
  3. If urgent, manually trigger outbox processing:
     ```bash
     python manage.py shell -c "from apps.common.outbox.tasks import process_pending_outbox_task; process_pending_outbox_task.delay()"
     ```

---

## 5. Command-Line Diagnostics (CLI)

The `check_shared_services` management command provides rapid command-line health inspection:

```bash
# Standard formatted ASCII table output
python manage.py check_shared_services

# JSON output for automated scripting or monitoring integrations
python manage.py check_shared_services --json

# Strict exit mode: returns exit code 1 if UNHEALTHY or CRITICAL alerts exist
python manage.py check_shared_services --strict

# Fast check skipping database metrics collection
python manage.py check_shared_services --no-metrics
```
