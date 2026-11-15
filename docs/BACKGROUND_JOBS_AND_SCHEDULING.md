# Background Jobs, Scheduling, and Retry Framework (M4.1, OCE-71)

**Issue:** [OCE-71](https://linear.app/oceanedge/issue/OCE-71/m41-background-jobs-scheduling-and-retry-framework)  
**Milestone:** M4 — Async Workflows, Integrations & Operational Foundations  
**Document Version:** 1.0  
**Authority:** D13, D14, D22, D06 (Section 13), D08 (Section 9)  

---

## 1. Architectural Scope & Objectives

The Background Jobs, Scheduling, and Retry Framework provides the foundational asynchronous worker infrastructure for Amar School. It powers outbox event dispatching, guardian notifications (SMS/push), student report generation, CSV/Excel roster imports, periodic sweeps, and cleanup routines.

### Key Invariants
- **Multi-Tenant Context Propagation:** Background jobs executing in Celery workers automatically inherit the tenant scope (`institution_id`) from the initiating web request or dispatching event, preventing cross-tenant data leaks.
- **End-to-End Correlation Tracing:** The caller's `request_id` is propagated into the task message headers, restored as the active correlation ID in the worker process, and logged with every task lifecycle event.
- **Idempotency & Deduplication:** Critical tasks (e.g. billing, SMS dispatch, attendance finalization) support idempotency keys backed by the Redis cache, ensuring at-most-once execution even under worker restarts or duplicate triggers.
- **Bounded Exponential Backoff with Jitter:** Transient network and service failures retry using exponential backoff with randomized jitter to prevent thundering herds against external SMS/telecom gateways.
- **Time Limits & Worker Resilience:** Strict execution limits prevent runaway tasks from starving queues: soft limit at 25 minutes (`SoftTimeLimitExceeded`) and hard kill at 30 minutes. Prefetch multiplier is pinned to `1` with late acknowledgments (`acks_late=True`).
- **Dead-Letter Capture & Operator Replay:** Permanently failed tasks and exhausted retries are recorded in `dead_letter_tasks` with sanitized payloads, allowing Head Teachers and administrators to inspect errors and re-enqueue jobs via REST APIs.

---

## 2. Worker Configuration & Queue Topology

Defined in `backend/config/settings/base.py`:

```python
# Celery worker reliability settings
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True

# Task execution time limits (seconds)
CELERY_TASK_SOFT_TIME_LIMIT = 1500  # 25 minutes
CELERY_TASK_TIME_LIMIT = 1800       # 30 minutes
```

### Queue Definitions & Routing
Tasks are assigned to dedicated queues based on their operational profile:

| Queue | Priority | Workload Profile | Typical Tasks |
| :--- | :--- | :--- | :--- |
| `notifications` | High | Latency-critical, I/O-bound | Guardian attendance SMS alerts, emergency school notifications, push notices |
| `default` | Medium | Interactive async jobs | User onboarding events, cache pre-warming, outbox dispatches |
| `sweeps` | Medium | Periodic scheduled jobs | Outbox recovery sweeper, expired OTP cleaner, session maintenance |
| `reports` | Low | CPU/memory-intensive, long-running | Term report card generation, institution analytics exports |
| `imports` | Low | High-throughput, bulk DB mutations | Student roster CSV/Excel uploads, exam marks batch imports |

In `base.py`, automatic queue routing is declared:
```python
CELERY_TASK_ROUTES = {
    "apps.common.outbox.tasks.*": {"queue": "sweeps"},
    "apps.common.tasks.notifications.*": {"queue": "notifications"},
    "apps.common.tasks.imports.*": {"queue": "imports"},
    "apps.common.tasks.reports.*": {"queue": "reports"},
}
```

---

## 3. Tenant Context Propagation & Correlation Tracing

Tenant isolation and correlation tracing are maintained across the asynchronous boundary via Celery signals and the `TenantAwareTask` base class.

### Automatic Signal Propagation (`apps.institutions.signals`)
1. **On Task Publish (`before_task_publish`):**
   - Automatically inspects `get_current_tenant_id()` and `get_current_request_id()`.
   - Injects `tenant_id` and `correlation_id` into Celery message headers before placing the task onto Redis.
2. **On Worker Pre-Run (`task_prerun`):**
   - Reads `tenant_id` from headers (or task kwargs fallback).
   - Activates thread-local tenant scope via `set_current_tenant(tenant_id)`.
   - Restores correlation ID via `set_current_request_id(correlation_id)`.
3. **On Worker Post-Run (`task_postrun`):**
   - Cleans the worker thread context, reverting tenant state to prevent leakage into subsequent jobs.
   - Resets correlation ID to default `"-"`.

### Base Class: `TenantAwareTask` (`apps.common.tasks.base.py`)
All domain tasks inherit from `TenantAwareTask`:
- Enforces `tenant_required = True` by default (raises `TenantContextMissingError` if invoked without a valid tenant context).
- Dynamically strips framework routing kwargs (`institution_id`, `tenant_id`, `correlation_id`, `idempotency_key`) before invoking functions that do not explicitly declare them in their signatures.
- Catches `SoftTimeLimitExceeded` for graceful cleanup before the hard worker timeout.

### Task Registration Decorators (`apps.common.tasks.decorators.py`)
```python
from apps.common.tasks import shared_tenant_task, idempotent_task

@shared_tenant_task(queue="reports")
def generate_grade_report(self, grade_id: int):
    # Runs with active tenant context and correlation ID
    ...

@idempotent_task(queue="notifications", ttl_seconds=86400)
def send_guardian_sms(self, recipient: str, message: str, idempotency_key: str):
    # Executes at most once per unique idempotency_key within 24 hours
    ...
```

---

## 4. Idempotency & Distributed Locking

### Idempotency Deduplication
Tasks marked with `idempotent = True` or `@idempotent_task` enforce at-most-once execution using Redis cache keys (`task:idempotency:<task_name>:<key>`):
1. **Pre-execution Check:**
   - If key state is `COMPLETED`, the task logs a message and skips execution immediately, returning `{"status": "skipped", "reason": "idempotent_already_completed"}`.
   - If key state is `IN_PROGRESS`, raises `TaskDuplicateExecutionError` to reject concurrent duplicate executions.
2. **Lock Acquisition:** Sets key state to `IN_PROGRESS` with a 10-minute safety TTL.
3. **Completion:** On success, transitions key state to `COMPLETED` with an idempotency TTL (default: 24 hours). On unhandled failure, deletes the in-progress lock so bounded retries can proceed.

### Distributed Task Lock (`acquire_task_lock`)
For singleton scheduled jobs (such as the outbox sweeper), `acquire_task_lock` provides mutual exclusion across multiple worker pods:

```python
from apps.common.tasks import acquire_task_lock, TaskLockError

try:
    with acquire_task_lock("outbox_sweeper", timeout_seconds=60):
        # Only one worker instance executes this block at a time
        sweep_stale_outbox_events()
except TaskLockError:
    logger.info("Outbox sweeper is already running in another worker. Skipping.")
```

---

## 5. Dead-Letter Capture & Data Model

When a task fails fatally, raises an unhandled non-retryable exception, or exhausts all retries (`max_retries = 5`), `TenantAwareTask.on_failure` intercepts the failure and persists an immutable dead-letter record.

### Model: `DeadLetterTask` (`dead_letter_tasks`)

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `UUIDField` (PK) | Unique dead-letter identifier (`uuid4`). |
| `task_id` | `CharField(255)` | Celery task UUID. Indexed. |
| `task_name` | `CharField(255)` | Qualified python task name (e.g. `apps.common.outbox.tasks.dispatch_outbox_events`). |
| `queue` | `CharField(64)` | Routing queue name. |
| `institution_id` | `ForeignKey(Institution)` | Tenant scoping. Nullable for platform tasks. |
| `correlation_id` | `CharField(100)` | Request correlation ID. |
| `args` | `JSONField` | Positional arguments (sanitized with credentials redacted). |
| `kwargs` | `JSONField` | Keyword arguments (sanitized with credentials redacted). |
| `exception_class` | `CharField(255)` | Class name of the terminal exception. |
| `error_message` | `TextField` | String representation of the error. |
| `traceback` | `TextField` | Full exception traceback. |
| `retry_count` | `PositiveIntegerField` | Number of retry attempts made before failure. |
| `status` | `CharField(20)` | `FAILED`, `RETRYING`, or `RESOLVED`. |
| `resolved_by` | `ForeignKey(User)` | Operator who resolved/replayed the dead letter. |
| `resolved_at` | `DateTimeField` | Timestamp of manual resolution or replay. |

### Credential Scrubbing & Audit Trail
- **Recursive Sanitization:** `sanitize_audit_payload` scrubs all passwords, PINs, tokens, cookies, and secret strings from `args` and `kwargs` before saving to `dead_letter_tasks`.
- **Audit Logging:** Emits an immutable audit event (`task.dead_letter`) referencing the `DeadLetterTask` UUID with `source = AuditSource.JOB`.

---

## 6. Dead-Letter Monitoring & Replay REST APIs

Scoped strictly to the active tenant institution. Requires `PermissionKey.AUDIT_VIEW` (`HEAD_TEACHER`, `COACHING_DIRECTOR`, `AUTHORIZED_STAFF`). Denied to `TEACHER` and `STUDENT` (`403 Forbidden`).

### Endpoints

#### 1. List Dead Letters
`GET /api/v1/institutions/<institution_id>/tasks/dead-letters/`
- **Query Parameters:** `status` (`FAILED`, `RETRYING`, `RESOLVED`), `task_name`, `queue`, `limit`, `offset`.
- **Response:**
```json
{
  "count": 1,
  "limit": 20,
  "offset": 0,
  "results": [
    {
      "id": "e8a93e32-2d1b-4cf7-8b01-a18a992e5912",
      "task_id": "7d92f581-2c91-4cf1-8a9d-5a639b71c110",
      "task_name": "apps.common.tasks.notifications.send_guardian_sms",
      "queue": "notifications",
      "correlation_id": "req-987654",
      "exception_class": "GatewayTimeoutError",
      "error_message": "SMS gateway did not respond within 10s",
      "retry_count": 5,
      "status": "FAILED",
      "created_at": "2026-11-15T10:00:00Z"
    }
  ]
}
```

#### 2. Inspect Single Dead Letter
`GET /api/v1/institutions/<institution_id>/tasks/dead-letters/<id>/`
- Returns full details including `args`, `kwargs`, and complete `traceback`.

#### 3. Replay Dead Letter
`POST /api/v1/institutions/<institution_id>/tasks/dead-letters/<id>/retry/`
- Re-enqueues the task onto its original queue with preserved tenant and correlation headers.
- Updates dead-letter status to `RETRYING`.
- Emits structured audit event `task.retried` with operator user reference.

---

## 7. Health Checks & Verification Probes

### 1. HTTP Celery Health Probes
- `GET /health/celery/` (Root liveness / readiness probe)
- `GET /api/v1/health/celery/` (API v1 versioned probe)

**Healthy Response (HTTP 200 OK):**
```json
{
  "status": "healthy",
  "check": "celery",
  "dependencies": {
    "broker": "healthy"
  }
}
```

**Degraded / Broker Failure Response (HTTP 503 Service Unavailable):**
```json
{
  "status": "unavailable",
  "check": "celery",
  "dependencies": {
    "broker": "unavailable"
  },
  "error": "Error 111 connecting to 127.0.0.1:6379. Connection refused."
}
```

### 2. Management CLI Command
```bash
python manage.py check_celery [--timeout 3.0]
```
Returns exit code `0` on successful broker ping, or exit code `1` with diagnostic stderr output on connection failure.

---

## 8. Developer & Operations Runbook

### Local Development Setup

1. **Start Redis Broker & Cache Containers:**
   ```bash
   docker compose up -d redis_broker redis_cache
   ```
   - Redis Broker: `127.0.0.1:6379`
   - Redis Cache: `127.0.0.1:6380`

2. **Verify Broker Connectivity:**
   ```bash
   cd backend
   .venv/bin/python manage.py check_celery
   ```

3. **Start Local Celery Worker:**
   ```bash
   cd backend
   .venv/bin/celery -A config.celery worker -l INFO -Q default,notifications,sweeps,reports,imports
   ```

4. **Start Local Celery Beat Scheduler (Periodic Sweeps):**
   ```bash
   cd backend
   .venv/bin/celery -A config.celery beat -l INFO
   ```

### Running Automated Tests
```bash
cd backend
# Run background task test suite
.venv/bin/pytest apps/common/tests/test_tasks.py -v

# Run full suite with coverage check
.venv/bin/pytest --cov --cov-fail-under=85
```
