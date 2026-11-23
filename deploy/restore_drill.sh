#!/usr/bin/env bash
# Non-destructive restore drill (OCE-88): restore the newest backup into a
# scratch database, measure elapsed time, check row counts, drop the scratch DB.
set -euo pipefail
umask 077

COMPOSE_FILE="$(cd "$(dirname "$0")" && pwd)/docker-compose.prod.yml"
ENV_FILE="$(dirname "$COMPOSE_FILE")/.env"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/amar-school}"
BACKUP_FILE="${BACKUP_FILE:-$(ls -1t "$BACKUP_DIR"/amar-school-*.dump 2>/dev/null | head -1)}"

[[ -n "$BACKUP_FILE" && -f "$BACKUP_FILE" ]] || { echo "No backup found in $BACKUP_DIR" >&2; exit 2; }
if [[ -f "$BACKUP_FILE.sha256" ]]; then sha256sum --check "$BACKUP_FILE.sha256"; fi
ARCHIVE="/backups/$(basename "$BACKUP_FILE")"
SCRATCH_DB="amar_school_restore_$(date -u +%Y%m%d%H%M%S)"

tools() {
  docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" run --rm -T db_tools "$@"
}

echo "Backup:  $BACKUP_FILE"
echo "Scratch: $SCRATCH_DB (non-production target)"

tools sh -c "dropdb --if-exists '$SCRATCH_DB' && createdb '$SCRATCH_DB'"

start=$SECONDS
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" run --rm -T \
  -e SCRATCH_DB="$SCRATCH_DB" -e ARCHIVE="$ARCHIVE" db_tools sh -c \
  'pg_restore -U "$PGUSER" -d "$SCRATCH_DB" --no-owner --no-acl --exit-on-error "$ARCHIVE"'
elapsed=$((SECONDS - start))

count_rows() {
  docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" run --rm -T \
    -e SCRATCH_DB="$SCRATCH_DB" db_tools sh -c \
    "psql -U \"\$PGUSER\" -d \"\$SCRATCH_DB\" -tAc 'select count(*) from $1'"
}

institutions=$(count_rows institutions)
users=$(count_rows users)
students=$(count_rows student_profiles)

echo "Restore elapsed: ${elapsed}s"
echo "Row checks: institutions=$institutions users=$users students=$students"

tools sh -c "dropdb '$SCRATCH_DB'"
echo "Scratch database dropped. Live database untouched."
