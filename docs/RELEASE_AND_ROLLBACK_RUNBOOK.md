# Release, Migration and Rollback Runbook (OCE-91)

**Provider-neutral.** No deploy target, registry or production credentials are configured.

## 1. Release gates

1. CI on the exact commit: lint, backend tests, migration drift, frontend checks, container build.
2. Immutable image/artifact tagged with the full commit SHA.
3. `scripts/preflight_release.sh` with production settings and a reachable database.
4. Fresh database backup + checksum before migrations.
5. Apply migrations as an explicit release step; stop on failure.
6. Deploy the immutable image.
7. `scripts/verify_release_health.sh` against the deployed base URL.
8. Role smoke tests and owner approval record.

## 2. Migration sequencing

- Never use `--fake` without a written incident reason.
- Never run destructive reverse migrations.
- If a migration fails, stop deployment; restore the pre-deploy backup only after owner approval.
- Record the image SHA, migration list, backup file and operator.

## 3. Rollback

- Application rollback: redeploy the previous immutable image (`PREVIOUS_IMAGE`).
- Database rollback: restore the pre-deploy backup into a controlled target only if the new schema/data is incompatible; otherwise keep the database and roll back code.
- Verify with `scripts/check_rollback_readiness.sh` before releasing; it checks the backup and previous image reference without deploying.
- After rollback, run health checks and smoke tests; record the incident and evidence.

## 4. Current status

Scripts are local/provider-neutral. Deployment, registry push, migration rehearsal against staging and a real rollback rehearsal remain external tasks requiring owner/hosting decisions.
