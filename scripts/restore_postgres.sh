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
  (cd "$(dirname "$BACKUP_FILE")" && sha256sum --check "$(basename "$BACKUP_FILE").sha256")
else
  echo "Warning: checksum file not found; continuing only after manual review." >&2
fi

if ! command -v pg_restore >/dev/null 2>&1; then
  echo "pg_restore is not installed." >&2
  exit 3
fi

client_major="$(pg_restore --version | sed -E 's/.* ([0-9]+)\..*/\1/')"
server_major="$(psql "$RESTORE_DATABASE_URL" -Atc 'show server_version' | cut -d. -f1)"
if [[ "$client_major" != "$server_major" && "${ALLOW_MISMATCHED_CLIENT:-NO}" != "YES" ]]; then
  echo "Refusing: pg_restore major ${client_major} does not match target major ${server_major}." >&2
  echo "Use a matching PostgreSQL client or set ALLOW_MISMATCHED_CLIENT=YES after review." >&2
  exit 5
fi

pg_restore --dbname="$RESTORE_DATABASE_URL" --clean --if-exists --no-owner --no-acl --exit-on-error "$BACKUP_FILE"

echo "Restore completed. Run migrations/check and smoke queries against the restore target."
echo "Destroy the restore target after recording evidence."
