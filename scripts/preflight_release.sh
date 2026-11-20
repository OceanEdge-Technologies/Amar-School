#!/usr/bin/env bash
# Pre-deployment checks (OCE-91). No deployment or secret output.
set -euo pipefail
cd "$(dirname "$0")/../backend"
PYTHON_BIN="${PYTHON_BIN:-python}"

: "${DJANGO_SETTINGS_MODULE:?Set DJANGO_SETTINGS_MODULE (e.g. config.settings.production)}"

"$PYTHON_BIN" manage.py check
"$PYTHON_BIN" manage.py makemigrations --check --dry-run
"$PYTHON_BIN" manage.py check_db --wait 30 --interval 2
"$PYTHON_BIN" manage.py showmigrations --plan >/dev/null

echo "Preflight checks passed. Take a database backup before applying migrations."
