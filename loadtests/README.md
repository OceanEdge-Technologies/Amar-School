# Amar School Staging Load-Test Harness (OCE-84 / M8.1)

**Status:** staging harness and data contract. These scripts do **not** establish production capacity. Run them only against an isolated, representative staging environment and report measured results with the dataset details.

## 1. What this covers

- Authenticated read-heavy traffic: faculty directory, students, attendance summary, monthly reports.
- Attendance peak write: bulk attendance for a class/period.
- Monthly report read burst.

Result publication is intentionally omitted: publication is a one-time transition per exam and cannot be repeated as a load scenario without manufacturing unlimited exams. Prepare a separate seeded-exam scenario if needed.

## 2. Required infrastructure

| Component | Requirement |
| :--- | :--- |
| API | Staging Django app at `BASE_URL`, same settings/version as target, debug off |
| Database | PostgreSQL 16 with the same schema/migrations, representative data volume, production-like indexes |
| Redis broker | Dedicated staging Redis with `noeviction`, Celery worker(s) connected |
| Redis cache | Separate Redis instance/role with the configured eviction policy |
| Celery | At least one worker and beat if import/SMS/notification scenarios are included |
| Monitoring | Server CPU/RAM, DB latency, Redis, queue depth, 4xx/5xx, and app request timings captured alongside k6 |
| Isolation | Dedicated load-test tenant(s); never production; no real guardian phone numbers |

## 3. Required data

The harness expects a seeded institution with:

- One SCHOOL tenant and, optionally, one COACHING_CENTER tenant.
- Users and ACTIVE memberships for `HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`.
- One ACTIVE academic year and one class/batch with a stable UUID.
- At least one active attendance period with a stable UUID.
- Enrollments for every load-test student, each with a stable UUID.
- One month with attendance records and one month without records.
- Premium and non-Premium tenants if testing entitlement paths.
- Valid access tokens for each role. Tokens must be obtained through the normal login flow; do not hard-code production credentials.

Recommended dataset sizes are configuration parameters, not capacity claims. Start with `STUDENT_COUNT=200`, `CLASSES=10`, `PERIODS=8`; scale only after a stable baseline.

## 4. Environment variables

| Variable | Purpose |
| :--- | :--- |
| `BASE_URL` | Staging API root, e.g. `https://staging.example/api/v1` |
| `TOKEN` | Bearer access token for the scenario role |
| `INSTITUTION_ID` | Institution ID sent in `X-Institution-ID` |
| `CLASS_ID` | Class/batch UUID for attendance writes |
| `PERIOD_ID` | Attendance period UUID |
| `ATTENDANCE_DATE` | Date in `YYYY-MM-DD` for the write scenario |
| `RECORDS_JSON` | JSON array of `{ "enrollment_id": "...", "status": "PRESENT" }` |
| `REPORT_MONTH` | Month in `YYYY-MM` for report reads |

## 5. Run

```bash
k6 run loadtests/k6/smoke.js \
  -e BASE_URL=https://staging.example/api/v1 \
  -e TOKEN=... -e INSTITUTION_ID=...

k6 run loadtests/k6/read-heavy.js ...

k6 run loadtests/k6/attendance-peak.js \
  -e CLASS_ID=... -e PERIOD_ID=... \
  -e ATTENDANCE_DATE=2026-11-20 \
  -e RECORDS_JSON='[{"enrollment_id":"...","status":"PRESENT"}]'

k6 run loadtests/k6/report-read.js \
  -e REPORT_MONTH=2026-10
```

## 6. Reporting rules

- Record the exact git SHA, dataset size, hardware, worker count, and k6 scenario/rate.
- Report p50/p95/p99 latency, requests/sec, error rate, DB/Redis saturation, and queue depth.
- Do not compare runs with different dataset sizes, hardware, or debug settings.
- Do not claim production capacity from local SQLite or single-container runs.
- File defects and unresolved decisions as linked issues; do not tune thresholds to hide failures.

## 7. Known gaps

- No automated data seeding command yet; seeding is a documented prerequisite.
- No staging environment is provisioned in this repository.
- Result-publication and import bursts need dedicated one-time datasets.
- Cache/queue failure injection belongs to OCE-86/OCE-87, not this harness.
