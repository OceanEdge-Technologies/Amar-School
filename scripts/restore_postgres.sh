#!/usr/bin/env bash
# Amar School PostgreSQL restore into a NON-PRODUCTION target (OCE-88).
set -euo pipefail
umask 077

: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required}"
: "${BACKUP_FILE:?BACKUP_FILE is required}"
: "${CONFIRM_RESTORE:?Set CONFIRM_RESTORE=YES to acknowledge the restore target}"

if [[ "${CONFIRM_RESTORE}" != "YES" ]]; then
  echo "Refusing: CONFIRM_RESTORE must be YES." >&2
  exit 2
fi

if [[ "${RESTORE_DATABASE_URL}" == *"prod"* && "${ALLOW_PRODUCTION_RESTORE:-NO}" != "YES" ]]; then
  echo "Refusing production-like target; use a non-production database." >&2
  exit 4
fi

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "Backup file not found." >&2
  exit 3
fi

if [[ -f "$BACKUP_FILE.sha256" ]]; then
  sha256sum --check "$BACKUP_FILE.sha256"
else
  echo "Warning: checksum file not found; continuing only after manual review." >&2
fi

if ! command -v pg_restore >/dev/null 2>&1; then
  echo "pg_restore is not installed." >&2
  exit 3
fi

pg_restore --dbname="$RESTORE_DATABASE_URL" --clean --if-exists --no-owner --no-acl "$BACKUP_FILE"

echo "Restore completed. Run migrations/check and smoke queries against the restore target."
echo "Destroy the restore target after recording evidence."
