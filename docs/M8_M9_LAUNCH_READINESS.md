# M8/M9 Readiness, Hosting Comparison and Go-Live Checklist

**Status:** preparation only. No staging results, provider choices, RPO/RTO values, accounts, credentials or production configuration are approved by this document.

## 1. Verified local evidence (2026-11-20)

| Check | Result |
| :--- | :--- |
| Backend tests | 1045 passed, 1 skipped with local Redis 6379/6380 |
| Without Redis | Exactly 3 Celery health-probe tests fail; restarting Redis makes them pass — environment-only |
| Frontend tests | 380 passed, 31 files |
| Frontend type/lint/format/build | `tsc`, ESLint, Prettier, `next build` pass |
| Ruff / migrations | Clean; no drift |
| CI | PRs #63–#86 green; merged-main CI verified separately |
| Query regression | Monthly report fixed-query test passes; student list 148→13 queries for 20 students; teacher directory 9 queries (OCE-85) |

## 2. M8 merged implementation (post-PR #82–#86)

| Issue | Merged PR | Repository-level work | Remaining external evidence |
| :--- | :--- | :--- | :--- |
| OCE-84 | #82 | `seed_loadtest_data`, harness, seeding runbook | Run baseline on representative staging |
| OCE-85 | #83 | Student-list N+1 removed (148→13/20); teacher directory 9; query budgets | Multi-tenant staging profile + latency/index evidence |
| OCE-86 | #84 | Guarded mock notification k6 harness | Staging throughput/backpressure/retry run |
| OCE-87 | #86 | Local resilience runner + evidence (148 tests; Redis outage reproduction) | Staging outage/backlog/worker/storage drills |
| OCE-88 | #85 | Backup/restore scripts + archive/checksum verification | Non-production restore drill + timings |

**M8 status:** **Code-complete, not fully complete.** No production capacity, RPO/RTO or recovery claims are made.

## 3. M8 issue status against code

### OCE-86 — cache, jobs, notifications throughput
Existing tests cover cache, outbox, retry, SMS and notification dispatch. Local Redis is available. **Not complete:** representative throughput, provider failures and queue backpressure require staging; no capacity claims are made.

### OCE-87 — security/resilience/failure injection
Existing suites cover tenant isolation, permissions, audit redaction, cache/outbox/provider failures. Local reproduction: Redis unavailable → 3 Celery health probes fail; Redis restored → pass. **Remaining:** real provider outage, storage outage, queue backlog and recovery drills against staging.

### OCE-88 — backup/restore
No PostgreSQL server or staging deployment is available locally, so no restore drill was performed. A production drill must define RPO/RTO only after owner approval and use a non-production restore target.

**Safe local procedure (not executed):**
1. Confirm `DATABASE_URL` is staging/non-production and record the exact revision.
2. `pg_dump --format=custom --no-owner` to an encrypted off-volume location.
3. Restore into a separate empty database with `pg_restore --clean --if-exists`.
4. Run migrations, `manage.py check`, smoke queries and API health checks.
5. Compare row counts for tenant/audit tables; record elapsed time; destroy the restore target.
Never run against production. Do not claim RPO/RTO until measured.

## 4. OCE-89 hosting comparison (indicative, not quotes)

| Option | Advantages | Trade-offs | Indicative monthly base* |
| :--- | :--- | :--- | :--- |
| Hetzner Cloud (Singapore/Helsinki) | Low cost, strong CPU/price, simple VPS | Self-managed Postgres/Redis/backups; fewer managed services | App+DB+Redis ≈ $25–60 |
| DigitalOcean (Singapore/Bangalore) | Managed Postgres/Redis, simple ops, backups | Higher cost at scale; region add-ons | ≈ $40–100 |
| AWS Lightsail / RDS (Mumbai) | Managed database/backups, ecosystem | Cost/complexity, egress, IAM overhead | ≈ $50–150 |
| Bangladesh VPS/colocation | Lowest local latency, local support | Operational burden, backup/power/security responsibility | Quote required |

\*Indicative only. Obtain current quotes for the approved region, instance size, storage, backup retention and egress. Bangladesh latency should be measured from Dhaka and Chittagong; do not promise numbers without measurement.

**Recommendation to evaluate first:** a Singapore-region VPS or managed platform with managed PostgreSQL and Redis, encrypted object storage and tested backups. Final provider/region remains Samiul's decision.

## 5. Go-live checklist (blocked items marked)

- [ ] Owner selects hosting/region and approves budget
- [ ] Production domains, TLS, DNS, secrets manager
- [ ] PostgreSQL 16, Redis broker/cache, workers, beat
- [ ] Private object storage and retention
- [ ] SMS/email/AI provider selection and credentials *(blocked)*
- [ ] Approved Bangla/English communication templates *(blocked)*
- [ ] AI production contract/privacy/audit decisions *(blocked)*
- [ ] Consent/legal review *(blocked)*
- [ ] Staging deployment and OCE-84/86/87 load/failure evidence
- [ ] Backup/restore drill with measured results
- [ ] Monitoring, alerts, incident and rollback runbooks
- [ ] Role-based UAT and security sign-off
- [ ] Migration rehearsal, smoke checks, go/no-go approval

## 6. M9 execution plan (actual state)

**Can be implemented locally now:**
- Finalize provider-neutral release/rollback and monitoring runbooks (completed in `M9_LAUNCH_RUNBOOKS.md`).
- Prepare UAT scenario scripts/checklists and rehearsal commands.
- Dry-run CI release checks, migration checks and smoke commands against disposable local services.

**Requires owner decisions:**
- Hosting provider, region, budget, managed vs self-hosted PostgreSQL/Redis and storage.
- Production SMS/email/AI provider selection and DPAs.
- Template copy, consent/legal policy, AI contract/privacy/audit, RPO/RTO.

**Requires staging/non-production infrastructure:**
- OCE-84/86/87 measured load, failure and recovery evidence.
- OCE-88 backup/restore drill and measured recovery time.
- OCE-90 production-shaped infrastructure, OCE-91 deploy/rollback rehearsal, OCE-92 alerts/runbooks verification, OCE-93 UAT/security sign-off.

**Recommended first M9 step:** owner approves hosting/region/budget and provides a staging target; deploy provider-neutral infrastructure, then run M8 evidence and M9 rehearsal.

## 7. External resources required

- Hosting account, region and budget approval
- Production SMS/email/AI provider credentials and data-processing terms
- A representative staging environment
- PostgreSQL backup/restore target
- Owner-approved template copy and consent/legal policy
