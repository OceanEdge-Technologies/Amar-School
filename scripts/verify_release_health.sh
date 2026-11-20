#!/usr/bin/env bash
# Post-deploy health verification (OCE-91). No credentials.
set -euo pipefail
: "${BASE_URL:?Set BASE_URL to the deployed API root, e.g. https://host/api/v1}"

for path in health/live health/ready health/services; do
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "${BASE_URL%/}/${path}")"
  if [[ "$code" -lt 200 || "$code" -ge 300 ]]; then
    echo "Health check failed: ${path} (HTTP ${code})" >&2
    exit 1
  fi
  echo "OK ${path} (HTTP ${code})"
done
