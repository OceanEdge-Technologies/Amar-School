# Amar School — Agent Notes

Bangla-first school/coaching management platform. Two independent workspaces; commands below assume the stated working directory.

## Workspaces & toolchain

- `backend/` — Django 5.1 + DRF modular monolith, Python 3.12. All Python commands run **inside `backend/`** with the single venv `backend/.venv/` (`python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements-dev.txt`). Python 3.14 is tolerated by a `BaseContext` shim in `backend/conftest.py`, but 3.12 is canonical.
- `frontend/` — Next.js 15 App Router, TypeScript strict, Tailwind v4. All JS commands run **inside `frontend/`**; use **pnpm v12** (`package.json` pins `pnpm@12.21.0`, CI uses `pnpm install --frozen-lockfile`). Do not substitute npm/yarn.
- `docker-compose.yml` (repo root) orchestrates: PostgreSQL 16 on `5432`, Celery broker Redis on `6379`, cache Redis on `6380`, Django on `8000`, plus Celery worker + beat. Docker commands run from the **repo root**. Compose uses development settings; host venv is not used in containers.
- Domain apps live in `backend/apps/<domain>/` (models, serializers, services, views, urls, tests, migrations); shared infra in `backend/apps/common/`; settings split in `backend/config/settings/{base,development,testing,production}.py`; API root `/api/v1/`.

## Verification commands (match CI)

Backend (venv active, in `backend/`):
```bash
python manage.py check
ruff check . && ruff format --check .     # ruff line-length 100; E501 ignored; migrations excluded
python manage.py makemigrations --check --dry-run
pytest --cov                              # coverage fail_under=85; migrations & tests excluded
python manage.py migrate && python manage.py showmigrations
```
- Single test: `pytest tests/test_health_checks.py` or `pytest -k <pattern>`.
- CI order matters: lint → `check_db --wait 30 --interval 2` → `check --database default` → `makemigrations --check --dry-run` (drift check **before** `migrate`) → `migrate` → `showmigrations` → `pytest --cov` → docker build → frontend. `.github/workflows/ci.yml` is the authority.

Frontend (in `frontend/`):
```bash
pnpm lint && pnpm format && pnpm type-check && pnpm test && pnpm build
```
- Single test: `pnpm test src/tests/api/<file>.test.ts`; a11y suite: `pnpm test:a11y` (axe-core, WCAG 2.2 AA). CI also runs `pnpm build`.

## Non-obvious quirks

- `pytest` uses `config.settings.testing` via `pyproject.toml` (in-memory SQLite, LocMem cache, eager Celery, mock SMS/AI/push/email) with `addopts = --strict-markers --no-migrations` — tests create schema from models, not migrations. **CI overrides `DJANGO_SETTINGS_MODULE` to `config.settings.development` via env var**, so CI tests hit live PostgreSQL + real Redis. A green local run does not guarantee CI parity; test DB-specific behavior against Docker before pushing.
- Migration rules: never edit/delete a migration already merged to `main`; always give descriptive `--name`; `makemigrations --check --dry-run` must report "No changes detected". Spec-driven development (D06/D12): do not create domain tables ahead of their milestone spec.
- `frontend/next.config.mjs` sets `skipTrailingSlashRedirect: true` deliberately — Django URLs end in `/` and Next's redirect drops POST bodies. Also `NEXT_DEV_API_PROXY` (in `.env.local`) proxies browser `/api/v1/*` calls to a deployed API for local dev; leave it unset in production builds.
- Frontend env is Zod-parsed in `src/lib/env.ts` with defaults; only `NEXT_PUBLIC_*` vars reach the browser. Copy `frontend/.env.example` → `.env.local`. `NEXT_PUBLIC_ENABLE_MOCK_FIXTURES=true` uses typed fixtures in `src/fixtures/` (M6); wiring them to the live DRF API is M7 work.
- Backend uses environment-aware logging: `X-Request-ID` tracing middleware and `SensitiveDataFilter` redaction. Health probes `/health/live`, `/health/ready` (also under `/api/v1/health/`) must never expose credentials/hosts/tracebacks.
- Server-side tenant isolation and role permissions (Django) are the sole security authority; frontend must never bypass them or assume tenant context.

## Useful shortcuts

- Demo data (local/UAT only): `python manage.py seed_demo_data` (idempotent; demo logins PIN `246810`; `--reset` flushes the DB). Never run against production.
- Diagnostics: `python manage.py check_db`, `check_celery`, `check_cache [--strict]`, `check_shared_services [--strict|--json]`, `check_production_environment` (validates names only, never prints values). Health/ops runbooks are in `docs/` (`DEVELOPER_RUNBOOK.md`, `SHARED_SERVICES_OBSERVABILITY_AND_RUNBOOK.md`, `DEPLOYMENT_VPS.md`, `RELEASE_AND_ROLLBACK_RUNBOOK.md`).
- Production deploy artifacts: `deploy/docker-compose.prod.yml`, `deploy/Caddyfile`, `scripts/*.sh` (preflight, backup/restore, release health). Load tests are k6-based in `loadtests/` against isolated staging only — not a capacity proof.

## Git workflow

One short-lived branch per Linear issue: `feature/<issue-key>-<short-description>`. Never push directly to `main` and never merge your own PR; all PRs require review.
