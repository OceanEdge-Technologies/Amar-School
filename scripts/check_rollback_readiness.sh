#!/usr/bin/env bash
# Rollback readiness check (OCE-91). Does not deploy or restore anything.
set -euo pipefail
: "${PREVIOUS_IMAGE:?Set PREVIOUS_IMAGE to the previously deployed immutable image/tag}"
: "${BACKUP_FILE:?Set BACKUP_FILE to the pre-deploy database backup}"

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "Backup file not found." >&2
  exit 3
fi
if [[ -x "$(dirname "$0")/verify_backup.sh" ]]; then
  BACKUP_FILE="$BACKUP_FILE" "$(dirname "$0")/verify_backup.sh"
fi

echo "Rollback prerequisites recorded for image: $PREVIOUS_IMAGE"
echo "Apply the provider's previous-image deployment step, then perform database restore only if required."
echo "This script intentionally does not execute deployment or restore."
