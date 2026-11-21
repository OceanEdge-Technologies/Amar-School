# OCE-88 — Backup, Restore and Recovery Runbook

**Status:** automation and procedure plus one local PostgreSQL 16 restore drill. No staging drill, production credentials or RPO/RTO approval exists; do not claim production recovery guarantees.

## Safety rules

- Never target a production database from a developer machine or CI.
- `restore_postgres.sh` refuses URLs containing `prod` unless `ALLOW_PRODUCTION_RESTORE=YES`; that override should be used only with explicit owner approval.
- Backups are created with mode-restricted permissions (`umask 077`).
- Never print `DATABASE_URL`, credentials, or backup contents.
- Record the git revision, institution scope, dataset size, timestamps, and checksum.
- Use a PostgreSQL client whose major version matches the server. The scripts refuse mismatched `pg_dump`/`pg_restore` majors unless `ALLOW_MISMATCHED_CLIENT=YES` is set after review; mismatches can emit settings the target server rejects.

## Backup

```bash
export DATABASE_URL='postgres://...'
export BACKUP_DIR='/secure/off-volume/backups'
export CONFIRM_BACKUP=YES
./scripts/backup_postgres.sh
```

Produces a custom-format dump and `.sha256` checksum. Store off the application volume with encryption and retention approved by the owner. Run the matching-major client, for example `docker exec <postgres-container> pg_dump ...`.

## Verify archive without restoring

```bash
export BACKUP_FILE=/secure/off-volume/backups/amar-school-....dump
./scripts/verify_backup.sh
```

This checks the checksum and reads the `pg_restore` catalogue only. It is not a restore drill.

## Restore drill (staging/non-production only)

1. Create a separate empty restore database.
2. Provide `RESTORE_DATABASE_URL` for that database and `CONFIRM_RESTORE=YES`.
3. Run `./scripts/restore_postgres.sh` (uses `--exit-on-error`; no partial restore is accepted).
4. Run migrations check, `manage.py check`, API health checks, and row-count/smoke queries.
5. Measure elapsed time and record evidence.
6. Destroy the restore target.

No RPO/RTO values are set until the owner approves targets and a measured drill exists.

## Local drill evidence (2026-11-21)

Performed against the local PostgreSQL 16 server using the `postgres:16` tooling from the `amar_school_db` container:

| Step | Result |
| :--- | :--- |
| Custom-format backup | 210 ms |
| Checksum + `pg_restore --list` verification | OK |
| Restore into a separate disposable database | 1,778 ms |
| Row counts after restore | institutions=2, users=0, audit_events=0 |
| Migrations present | 43 |
| Restore target cleanup | Dropped |

This proves the scripts and archive are usable locally. It is **not** a staging restore drill, does not use representative data volume, and does not establish RPO/RTO.

## Not done here

- No staging restore drill with representative data volume.
- No production infrastructure, credentials or storage provider is configured.
- OCE-86/87 staging throughput and failure-injection evidence remains outstanding.

