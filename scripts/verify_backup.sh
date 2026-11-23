#!/usr/bin/env bash
# Verify a PostgreSQL custom-format backup without restoring it (OCE-88).
set -euo pipefail

: "${BACKUP_FILE:?BACKUP_FILE is required}"

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "Backup file not found." >&2
  exit 3
fi

if [[ -f "$BACKUP_FILE.sha256" ]]; then
  (cd "$(dirname "$BACKUP_FILE")" && sha256sum --check "$(basename "$BACKUP_FILE").sha256")
else
  echo "Warning: checksum file missing; verification is incomplete." >&2
fi

if ! command -v pg_restore >/dev/null 2>&1; then
  echo "pg_restore is not installed." >&2
  exit 3
fi

pg_restore --list "$BACKUP_FILE" >/dev/null
echo "Backup archive verified: checksum and pg_restore catalogue are readable."
echo "This is NOT a restore drill; restore into a separate non-production database to prove recovery."
