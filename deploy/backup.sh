#!/usr/bin/env bash
# Nightly PostgreSQL backup for the Compose stack (OCE-88/OCE-92).
# Writes directly into the mounted backup volume and verifies the archive.
set -euo pipefail
umask 077

COMPOSE_FILE="$(cd "$(dirname "$0")" && pwd)/docker-compose.prod.yml"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/amar-school}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
name="amar-school-${stamp}.dump"

mkdir -p "$BACKUP_DIR"

docker compose -f "$COMPOSE_FILE" --env-file "$(dirname "$COMPOSE_FILE")/.env" run --rm -T \
  -e STAMP="$stamp" db_tools sh -c \
  'pg_dump -U "$PGUSER" -d "$PGDATABASE" --format=custom --no-owner --no-acl -f "/backups/amar-school-${STAMP}.dump"'

sha256sum "$BACKUP_DIR/$name" > "$BACKUP_DIR/$name.sha256"

docker compose -f "$COMPOSE_FILE" --env-file "$(dirname "$COMPOSE_FILE")/.env" run --rm -T db_tools \
  pg_restore --list "/backups/$name" >/dev/null

find "$BACKUP_DIR" -name 'amar-school-*.dump' -type f -mtime "+${RETENTION_DAYS}" -delete
find "$BACKUP_DIR" -name 'amar-school-*.dump.sha256' -type f -mtime "+${RETENTION_DAYS}" -delete

echo "Backup verified: $BACKUP_DIR/$name"
