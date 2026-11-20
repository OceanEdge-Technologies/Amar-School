# M9 Hosting and Deployment Architecture (OCE-89)

**Provider-neutral decision package.** No provider, region, account or budget is selected here.

## 1. Required deployment topology

```
Client (Bangladesh)
   |
   v
TLS reverse proxy / load balancer
   |-- Django API (Gunicorn/ASGI, >=2 workers)
   |-- Static assets (CDN or reverse proxy)
   |
   +--> PostgreSQL 16 (private network, backups, restore-tested)
   +--> Redis broker (noeviction, persistence)
   +--> Redis cache (eviction permitted)
   +--> Celery worker(s) + beat
   +--> Private object storage (encrypted, pre-signed access)
   +--> SMS/email providers (mock in staging; owner-selected later)
   +--> AI provider (deferred; mock/provider-neutral)
```

Hard requirements:

- PostgreSQL 16 with point-in-time/daily backups and a tested non-production restore target.
- Separate Redis broker and cache roles (D14); never one eviction policy for both.
- Private object storage with 15-minute pre-signed downloads; no public URLs.
- TLS, secure cookies, HSTS, no debug, non-wildcard hosts.
- Health probes exposed for load balancer and monitoring.
- Horizontal API scaling possible; Celery workers scaled independently.
- Outbound access to SMS/email providers and optional AI provider.
- Secret manager/environment injection; no secrets in images or Git.

## 2. Provider evaluation criteria

| Criterion | Weight / requirement |
| :--- | :--- |
| Bangladesh latency | Measure from Dhaka and Chittagong; no claims without measurement |
| PostgreSQL | Version 16, backups, PITR or daily restore, private networking |
| Redis | Two roles or two instances, persistence/eviction control |
| Compute | 2+ API workers, Celery workers, beat, headroom for attendance peaks |
| Storage | Private S3-compatible, encryption, lifecycle/retention |
| Operations | Monitoring, logs, alerts, rollback, support/SLA |
| Cost | Current quote for compute, DB, Redis, storage, egress, backups |
| Exit | Standard PostgreSQL dump/restore, S3-compatible storage, container portability |

## 3. Deployment patterns to compare

1. Single VPS/VM with Docker Compose and self-managed PostgreSQL/Redis.
2. VM(s) with managed PostgreSQL/Redis and private object storage.
3. Managed container platform with managed database/cache and object storage.

Do not choose until the owner compares quotes and measured Dhaka/Chittagong latency. Indicative cost bands are in `docs/M8_M9_LAUNCH_READINESS.md`; they are not quotes.

## 4. Environment and release expectations

- Staging and production use separate credentials and data.
- Images/artifacts are immutable and tagged with the commit SHA.
- Migrations run as a controlled release step with a pre-deploy backup.
- Rollback is previous image + restore-based database recovery; no destructive reverse migrations.
- Monitoring covers API, DB, Redis, workers, outbox, storage, SMS/email failures.

## 5. Decision checklist for owner

- [ ] Provider and region
- [ ] Budget and instance/database sizes
- [ ] Managed vs self-managed PostgreSQL/Redis
- [ ] Private storage option and retention
- [ ] TLS/DNS/domain ownership
- [ ] Backup retention and RPO/RTO approval
- [ ] Provider DPAs/credentials for SMS/email/AI
- [ ] Staging environment availability

## 6. Verification status

Architecture and checklists are local artifacts only. No hosting account, deployment, latency measurement, cost quote, restore drill or production configuration was performed.
