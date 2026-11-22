#!/usr/bin/env bash
# Nightly PostgreSQL backup for the Compose production stack (OCE-88/OCE-92).
# Runs on the host; dumps through the running db container (no credentials printed).
set -euo pipefail
umask 077

COMPOSE_FILE="$(cd "$(dirname "$0")" && pwd)/docker-compose.prod.yml"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/amar-school}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$BACKUP_DIR/amar-school-${stamp}.dump"

docker compose -f "$COMPOSE_FILE" exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl' > "$file"

sha256sum "$file" > "$file.sha256"

# Structural verification: the archive must list objects without a restore.
if ! docker compose -f "$COMPOSE_FILE" exec -T db sh -c "pg_restore --list /dev/stdin" < "$file" >/dev/null; then
  echo "Backup verification failed: $file" >&2
  exit 1
fi

find "$BACKUP_DIR" -name 'amar-school-*.dump' -type f -mtime "+${RETENTION_DAYS}" -delete
find "$BACKUP_DIR" -name 'amar-school-*.dump.sha256' -type f -mtime "+${RETENTION_DAYS}" -delete

echo "Backup verified: $file"
