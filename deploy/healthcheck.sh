#!/usr/bin/env bash
# Recurring health probe for the deployed stack (OCE-92).
# Non-zero exit surfaces in `systemctl status` and the journal; wire the journal
# to the owner's alert channel when one is chosen.
set -uo pipefail

BASE_URL="${BASE_URL:?Set BASE_URL (e.g. https://host)}"
fail=0

for probe in live ready celery cache services; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "${BASE_URL%/}/health/${probe}" || true)"
  if [[ "${code}" -lt 200 || "${code}" -ge 300 ]]; then
    logger -t amar-school-health "FAIL /health/${probe} HTTP ${code}"
    fail=1
  fi
done

[[ "$fail" -eq 0 ]] && logger -t amar-school-health "OK all probes"
exit "$fail"
