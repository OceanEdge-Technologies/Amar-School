# Amar School — Backend

Modular-monolith backend application for Amar School management system, built using Python 3.12+, Django 5.x, and Django REST Framework.

## Architecture & Layout

```
backend/
├── .venv/                   # Standard single Python virtual environment (ignored by git)
├── config/                  # Django project configuration & settings
│   ├── settings/
│   │   ├── base.py          # Shared settings (Asia/Dhaka timezone, DRF, Apps)
│   │   ├── development.py   # Local dev overrides (CORS, DEBUG=True)
│   │   ├── production.py    # Hardened production settings
│   │   └── testing.py       # Fast in-memory test configuration
│   ├── asgi.py
│   ├── wsgi.py
│   └── urls.py              # Root routing (/api/v1/)
├── apps/                    # Modular monolith domain applications
│   ├── __init__.py
│   ├── api/                 # Versioned API entrypoint (/api/v1/)
│   │   ├── apps.py
│   │   ├── urls.py
│   │   ├── views.py
│   │   └── tests/
│   └── common/              # Common infrastructure & provider abstractions
│       ├── ai/              # AI provider interface & deterministic Bangla mock
│       ├── notifications/   # SMS, Email, Push providers & zero-cost mocks
│       ├── outbox/          # Transactional outbox model & Celery dispatcher
│       └── storage/         # StorageService interface, S3 & signed local disk adapters
├── tests/                   # Top-level integration & settings tests
├── Dockerfile               # Development container image
├── manage.py
├── pyproject.toml           # Tool & packaging configuration (pytest, ruff)
├── requirements.txt         # Pinned production dependencies
└── requirements-dev.txt     # Development and test dependencies
```

---

## 1. Local Python Development (Single `backend/.venv/`)

All backend development uses **one single virtual environment** at `backend/.venv/`. All commands in this section are run **inside the `backend/` directory**.

### Initial Setup
```bash
# If starting from repository root:
cd backend

# Create virtual environment
python3.12 -m venv .venv

# Activate virtual environment
source .venv/bin/activate

# Install dependencies
pip install -r requirements-dev.txt
```
*(Tip: `uv` can also be used: `uv venv --python 3.12 .venv && uv pip install -r requirements-dev.txt`)*

### Subsequent Sessions
```bash
# Ensure you are in backend/
source .venv/bin/activate
```

### Verification & Testing (Inside `backend/`)
Once `.venv` is activated:
```bash
# Verify Django system check
python manage.py check

# Run automated test suite (with coverage)
pytest --cov

# Lint and format checks (single command)
ruff check . && ruff format --check .

# Auto-fix linting issues & reformat code
ruff check --fix . && ruff format .

# Start development server
python manage.py runserver
```
Visit http://127.0.0.1:8000/api/v1/ to view the API v1 entry point:
```json
{
  "data": {
    "name": "Amar School API",
    "version": "v1",
    "status": "active"
  },
  "meta": {
    "request_id": "..."
  }
}
```

---

## 2. Docker Compose Environment (From Repository Root)

Docker containers run their own isolated Python runtime and do **not** depend on the host `.venv`.

From the repository root (`/Amar School`):
```bash
docker compose up -d
```
* Backend API: http://127.0.0.1:8000/api/v1/
* PostgreSQL: `127.0.0.1:5432`

Run checks inside container:
```bash
docker compose exec backend python manage.py check --database default
docker compose exec backend python manage.py check_db
docker compose exec backend pytest
```

Stop containers:
```bash
docker compose down
```

---

## 3. Database & Migrations Runbook

Amar School uses PostgreSQL 16 as its primary relational datastore via the `psycopg` (v3) driver.

### Database Connectivity Check

A custom management command, `check_db`, validates database connectivity with detailed failure diagnostics and optional polling retry support (useful in Docker and CI startup sequences):

```bash
# Check default database connection
python manage.py check_db

# With wait/retry polling (e.g. wait up to 30s with 1s interval)
python manage.py check_db --wait 30 --interval 1

# Check inside Docker container
docker compose exec backend python manage.py check_db
```

### Migration Workflow & Conventions

1. **Baseline Migrations**: Core Django apps (`admin`, `auth`, `contenttypes`, `sessions`) provide the migration baseline.
2. **Spec-Driven Model Creation**: Per D06 and D12, no domain or business models/tables are created prematurely. Domain tables (tenancy, users, academics) are introduced strictly within their designated milestones.
3. **Migration Commands**:
   ```bash
   # Apply migrations
   python manage.py migrate

   # Inspect applied and pending migrations
   python manage.py showmigrations

   # Check for ungenerated migrations (CI drift detection)
   python manage.py makemigrations --check --dry-run
   ```
4. **Conventions**:
   * Always write descriptive migration names (`--name`).
   * Never edit or delete an already committed/shared migration.
   * Always verify that `makemigrations --check --dry-run` reports no changes before committing.

---

## 4. Continuous Integration (CI)

The GitHub Actions workflow (`.github/workflows/ci.yml`) runs on all pushes and pull requests targeting `main`:
1. **`lint`**: Validates code quality and PEP 8 formatting with `ruff`.
2. **`test-and-migrations`**: Runs against an ephemeral PostgreSQL 16 service container, validating connection (`check_db`), migrations (`migrate`), drift detection (`makemigrations --check --dry-run`), and running the full pytest suite.
3. **`docker-build`**: Builds the backend container image (`docker build`) and verifies container startup (`python manage.py check`).

---

## 5. Structured Logging & Health Checks

Amar School backend implements environment-aware structured logging and standard orchestration health probes.

### Health Check Endpoints

| Endpoint | Purpose | External Dependencies | Success Status | Failure Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET /health/live` | Process Liveness | None (lightweight process probe) | `200 OK` | `503` (process stopped) |
| `GET /health/ready` | Dependency Readiness | PostgreSQL 16 connectivity check | `200 OK` | `503 Service Unavailable` |

*Note: Also accessible under `/api/v1/health/live` and `/api/v1/health/ready`.*

**Security Guarantee:** Per D07 and D09, health endpoints **never** expose passwords, credentials, database hostnames, IP addresses, or internal error tracebacks.

### Structured Logging & Sensitive Data Redaction

1. **Request Tracing (`RequestIDMiddleware`):**
   - Ingests or generates an `X-Request-ID` (UUID4).
   - Injects `request_id` into Python `logging` context via `ContextVar` and `RequestIDFilter`.
   - Propagates `X-Request-ID` on HTTP response headers.
2. **Sensitive Value Masking (`SensitiveDataFilter`):**
   - Automatically redacts passwords, tokens (`Bearer`, `Basic`), secret keys, and database connection strings before writing to standard streams.
3. **Environment-Aware Formatters:**
   - **Development (`DJANGO_DEBUG=True`):** Human-readable formatted console output: `[{asctime}] [{levelname}] [{name}] [request_id:{request_id}] {message}`.
   - **Production:** Structured single-line JSON (`JSONFormatter`) for ingestion by log collectors.

---

## 6. Full Developer Runbook

For complete setup guides, troubleshooting steps, and CI reproduction runbooks, see [docs/DEVELOPER_RUNBOOK.md](file:///home/samiul/Projects/Amar%20School/docs/DEVELOPER_RUNBOOK.md).
