#!/usr/bin/env bash
# Non-destructive restore drill (OCE-88).
# Restores the newest backup into a scratch database, measures elapsed time,
# checks row counts, then drops the scratch database. The live database is
# never touched.
set -euo pipefail
umask 077

COMPOSE_FILE="$(cd "$(dirname "$0")" && pwd)/docker-compose.prod.yml"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/amar-school}"
BACKUP_FILE="${BACKUP_FILE:-$(ls -1t "$BACKUP_DIR"/amar-school-*.dump 2>/dev/null | head -1)}"

if [[ -z "${BACKUP_FILE}" || ! -f "${BACKUP_FILE}" ]]; then
  echo "No backup found in $BACKUP_DIR" >&2
  exit 2
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  sha256sum --check "${BACKUP_FILE}.sha256"
fi

SCRATCH_DB="amar_school_restore_$(date -u +%Y%m%d%H%M%S)"
echo "Backup:   $BACKUP_FILE"
echo "Scratch:  $SCRATCH_DB (non-production target)"

db_exec() {
  docker compose -f "$COMPOSE_FILE" exec -T db sh -c "$1"
}

db_exec "createdb -U \"\$POSTGRES_USER\" \"$SCRATCH_DB\""

start=$SECONDS
docker compose -f "$COMPOSE_FILE" exec -T db \
  sh -c "pg_restore -U \"\$POSTGRES_USER\" -d \"$SCRATCH_DB\" --no-owner --no-acl" < "$BACKUP_FILE"
elapsed=$((SECONDS - start))

counts=$(db_exec "psql -U \"\$POSTGRES_USER\" -d \"$SCRATCH_DB\" -tAc \"select 'institutions='||count(*) from institutions_institution\"")
users=$(db_exec "psql -U \"\$POSTGRES_USER\" -d \"$SCRATCH_DB\" -tAc \"select 'users='||count(*) from users_user\"")
students=$(db_exec "psql -U \"\$POSTGRES_USER\" -d \"$SCRATCH_DB\" -tAc \"select 'students='||count(*) from students_studentprofile\"")

echo "Restore elapsed: ${elapsed}s"
echo "Row checks: $counts $users $students"

db_exec "dropdb -U \"\$POSTGRES_USER\" \"$SCRATCH_DB\""
echo "Scratch database dropped. Live database untouched."
