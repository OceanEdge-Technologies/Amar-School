# OCE-88 — Backup, Restore and Recovery Runbook

**Status:** automation and procedure only. No restore drill was performed in this environment; do not claim RPO/RTO or proven recovery until measured on staging/approved infrastructure.

## Safety rules

- Never target a production database from a developer machine or CI.
- `restore_postgres.sh` refuses URLs containing `prod` unless `ALLOW_PRODUCTION_RESTORE=YES`; that override should be used only with explicit owner approval.
- Backups are created with mode-restricted permissions (`umask 077`).
- Never print `DATABASE_URL`, credentials, or backup contents.
- Record the git revision, institution scope, dataset size, timestamps, and checksum.

## Backup

```bash
export DATABASE_URL='postgres://...'
export BACKUP_DIR='/secure/off-volume/backups'
export CONFIRM_BACKUP=YES
./scripts/backup_postgres.sh
```

Produces a custom-format dump and `.sha256` checksum. Store off the application volume with encryption and retention approved by the owner.

## Verify archive without restoring

```bash
export BACKUP_FILE=/secure/off-volume/backups/amar-school-....dump
./scripts/verify_backup.sh
```

This checks the checksum and reads the `pg_restore` catalogue only. It is not a restore drill.

## Restore drill (staging/non-production only)

1. Create a separate empty restore database.
2. Provide `RESTORE_DATABASE_URL` for that database and `CONFIRM_RESTORE=YES`.
3. Run `./scripts/restore_postgres.sh`.
4. Run migrations check, `manage.py check`, API health checks, and row-count/smoke queries.
5. Measure elapsed time and record evidence.
6. Destroy the restore target.

No RPO/RTO values are set until the owner approves targets and a measured drill exists.

## Not done here

- No PostgreSQL server was available locally; no drill was executed.
- No production infrastructure, credentials or storage provider is configured.
- OCE-86/87 staging throughput and failure-injection evidence remains outstanding.
