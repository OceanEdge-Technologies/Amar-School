# Monitoring, Alerting, Backup and Incident Runbook (OCE-92)

**Provider-neutral.** No monitoring vendor, paging service or production credentials are configured.

## 1. Signals to monitor

- API: 5xx rate, latency, saturation; auth failures and rate-limit denials.
- PostgreSQL: connections, slow queries, replication/backup status, disk.
- Redis broker/cache: availability, memory/eviction, queue depth.
- Celery: queue depth, retry/dead-letter count, worker heartbeats, beat schedule.
- Outbox: pending/failed backlog and delivery age.
- Storage: availability, upload/download failures, capacity.
- SMS/email: delivery failure rate, retries, provider configuration state.
- Audit: unexpected gaps or permission-denial spikes.

Alert thresholds and paging routes require owner approval; do not copy arbitrary numbers into production.

## 2. Health checks

```bash
BASE_URL=https://host/api/v1 ./scripts/check_operational_health.sh
```

Probes: `/health/live`, `/health/ready`, `/health/celery`, `/health/cache`, `/health/services`.

## 3. Backup scheduling

`deploy/systemd/amar-school-backup.service` and `.timer` run the existing guarded backup script daily at 02:30 with a randomised delay. The unit reads `/etc/amar-school/backup.env` (owner-created, mode 0600) and contains no secrets.

Install after owner approval:

```bash
sudo install -m 0644 deploy/systemd/amar-school-backup.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now amar-school-backup.timer
```

Adjust the backup window to the owner-approved schedule. Verify backups with `scripts/verify_backup.sh`; restore drills remain OCE-88.

## 4. Incident response

1. Declare severity and incident owner; preserve logs/audit evidence.
2. Check health probes and dependency dashboards; do not paste secrets into tickets.
3. For provider outages, pause dispatch, retain outbox/SMS records, retry after recovery.
4. For Redis broker loss, keep web available, pause workers, prevent duplicate replays.
5. For database issues, fail closed; do not restore production without owner approval.
6. Record timeline, impact, tenant scope, mitigation and follow-up issues.
7. Run post-incident review and update runbooks/tests.

## 5. Verification status

Scripts and units are repository-level only. No monitoring provider, alert route, backup timer, incident drill or production system was configured.
