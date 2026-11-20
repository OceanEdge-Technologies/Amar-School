#!/usr/bin/env bash
# Amar School PostgreSQL backup (OCE-88). Non-destructive; no production by default.
set -euo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_DIR:?BACKUP_DIR is required}"
: "${CONFIRM_BACKUP:?Set CONFIRM_BACKUP=YES to acknowledge the target database}"

if [[ "${CONFIRM_BACKUP}" != "YES" ]]; then
  echo "Refusing: CONFIRM_BACKUP must be YES." >&2
  exit 2
fi

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "pg_dump is not installed." >&2
  exit 3
fi

mkdir -p "$BACKUP_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$BACKUP_DIR/amar-school-${stamp}.dump"

pg_dump --dbname="$DATABASE_URL" --format=custom --no-owner --no-acl --file="$file"
sha256sum "$file" > "$file.sha256"

echo "Backup written: $file"
echo "Checksum written: $file.sha256"
echo "Record the revision and dataset details separately; never print DATABASE_URL."
