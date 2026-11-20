#!/usr/bin/env bash
# Operational health probe check (OCE-92). No credentials or secret output.
set -euo pipefail
: "${BASE_URL:?Set BASE_URL to the API root, e.g. https://host/api/v1}"

failed=0
for path in health/live health/ready health/celery health/cache health/services; do
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "${BASE_URL%/}/${path}" || true)"
  if [[ "$code" -ge 200 && "$code" -lt 300 ]]; then
    echo "OK ${path} (HTTP ${code})"
  else
    echo "FAIL ${path} (HTTP ${code})" >&2
    failed=1
  fi
done
exit "$failed"
