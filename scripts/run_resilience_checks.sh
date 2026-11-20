#!/usr/bin/env bash
# Repeatable local resilience regression checks (OCE-87). No production access.
set -euo pipefail
cd "$(dirname "$0")/../backend"

if ! command -v redis-cli >/dev/null 2>&1; then
  echo "redis-cli is required for local resilience checks." >&2
  exit 3
fi
redis-cli -p 6379 ping >/dev/null
redis-cli -p 6380 ping >/dev/null

python -m pytest \
  apps/common/tests/test_cache.py \
  apps/common/tests/test_outbox.py \
  apps/common/tests/test_sms.py \
  apps/common/tests/test_notifications.py \
  apps/common/tests/test_providers.py \
  apps/common/tests/test_tasks.py \
  apps/common/tests/test_storage.py \
  -q
