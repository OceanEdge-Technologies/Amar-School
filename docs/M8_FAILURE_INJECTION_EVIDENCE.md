# M8 — Local Resilience and Failure-Injection Evidence (OCE-87)

**Scope:** automated local evidence only. No staging, real provider, or production outage was tested. No capacity claims.

## Repeatable command

Start local Redis broker/cache on ports 6379/6380, then:

```bash
./scripts/run_resilience_checks.sh
```

The script runs cache, outbox, SMS, notification, provider, task-health and storage suites. It does not stop services, send real messages, or access external providers.

## Covered behaviours

| Area | Evidence |
| :--- | :--- |
| Cache outage | `test_cache.py::TestSafeDegradation` (get/set/delete/get-or-set/invalidation) |
| Cache health | `test_cache.py::TestCacheHealthProbes` |
| Outbox retry/backoff | `test_outbox.py` retry and idempotent-delivery tests |
| SMS gateway failure | `test_sms.py::test_send_single_sms_gateway_failure_handling` |
| Email provider failure | `test_notifications.py` delivery-failure tests |
| Provider redaction/timeouts | `test_providers.py` MuthoSMS/SMTP failure tests |
| Celery health | `test_tasks.py` Celery probes |
| Storage failure | `test_storage.py` failure/isolation tests |
| Tenant/auth/audit | security and tenant-isolation suites |

## Redis outage reproduction (local)

Observed: with Redis stopped, the three `TestCeleryHealthProbes` tests fail; with Redis restored they pass. This distinguishes environment loss from an application defect. Run the same sequence only on a disposable local/staging environment:

1. `redis-cli -p 6379 shutdown nosave && redis-cli -p 6380 shutdown nosave`
2. Run `pytest apps/common/tests/test_tasks.py -q` — expect health-probe failures.
3. Restart Redis configured for the environment.
4. Re-run — expect pass.

Do not run this against a shared/staging system without owner coordination.

## Not tested / external

- Real Redis failover, queue backpressure under production load, worker loss, provider outages, storage outages and recovery timings.
- Staging UAT and capacity measurements (OCE-84/86).
- Backup/restore drill (OCE-88).

No new application defects were found in the local suite; the remaining evidence requires a representative staging environment.
