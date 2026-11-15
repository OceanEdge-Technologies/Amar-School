# Amar School — Developer Runbook

**Milestone:** M2 — Project Setup & Dev Environment  
**Last Verified:** 2026-11-14  
**Source of Truth:** Linear Architecture Specifications (D01–D17; see [docs/DECISION_REGISTER.md](file:///home/samiul/Projects/Amar%20School/docs/DECISION_REGISTER.md))

---

## 1. Prerequisites & Tooling

| Tool | Version Requirement | Purpose |
| :--- | :--- | :--- |
| **Docker & Docker Compose** | Docker 24+, Compose v2+ | Multi-container development environment (Backend, PostgreSQL 16, Redis Broker & Cache, Celery) |
| **Python** | 3.12.x (CPython) | Primary runtime for modular-monolith backend (required for host development) |
| **PostgreSQL** | 16-alpine (containerized) | Primary relational database using binary `psycopg` (v3) driver |
| **Redis** | 7-alpine (containerized) | Message broker (Port 6379) and cache/throttling (Port 6380) |
| **Celery** | 5.4.0+ | Distributed asynchronous task queue and beat scheduler |
| **Ruff** | 0.8.0+ | Fast Python linter and code formatter |
| **pytest & pytest-cov** | 8.3.3 / 6.0.0 | Test runner and test coverage enforcement (`fail_under = 85`) |
| **Git & GitHub CLI (`gh`)** | Git 2.40+, gh 2.40+ | Version control and Pull Request workflow |

---

## 2. Repository Layout & Architecture

Amar School uses a **modular monolith** backend with strict environment isolation:

```
Amar School/
├── .github/
│   └── workflows/
│       └── ci.yml             # GitHub Actions CI workflow (lint, test-migrations, docker-build)
├── backend/
│   ├── .venv/                 # Canonical single virtual environment (gitignored)
│   ├── apps/                  # Modular monolith applications
│   │   ├── api/               # Versioned API gateway, health checks, and tracing middleware
│   │   ├── common/            # Common infrastructure & provider abstractions (outbox, storage, AI, mocks)
│   │   ├── institutions/      # Multi-tenancy, institution model, isolation managers, and context
│   │   └── users/             # User identity, phone identifiers, PIN security, and memberships
│   ├── config/                # Django project settings
│   │   ├── settings/
│   │   │   ├── base.py        # Shared settings (Asia/Dhaka timezone, DRF, logging)
│   │   │   ├── development.py # Local dev overrides (CORS, debug mode)
│   │   │   ├── production.py  # Hardened security settings (strict env validation)
│   │   │   └── testing.py     # Fast in-memory SQLite configuration
│   │   ├── asgi.py            # ASGI application entrypoint
│   │   ├── celery.py          # Celery application entrypoint
│   │   ├── wsgi.py            # WSGI application entrypoint
│   │   └── urls.py            # Root URL routing (/health/*, /api/v1/*, admin)
│   ├── tests/                 # Integration, settings, database, and smoke test suites
│   ├── Dockerfile             # Development container image (python:3.12-slim)
│   ├── manage.py
│   ├── pyproject.toml         # Tooling configuration (pytest, coverage, ruff)
│   ├── requirements.txt       # Production dependencies
│   └── requirements-dev.txt   # Development dependencies (pytest, ruff, pytest-cov)
├── docs/
│   ├── AUTHENTICATION_AND_IDENTITY.md # User identity, phone/PIN security, and memberships (OCE-64)
│   ├── DECISION_REGISTER.md   # Architectural Decision Register (D01–D17)
│   ├── DEVELOPER_RUNBOOK.md   # This runbook
│   └── TENANCY.md             # Multi-tenancy architecture and developer contracts (TEN-001–TEN-009)
├── docker-compose.yml         # Container orchestration (backend + PostgreSQL 16)
├── .env.example               # Environment variables template
└── README.md                  # Project overview and quickstart
```

---

## 3. Environment & Secrets Management

Configuration follows **12-Factor App principles**. Secrets must **never** be committed to version control.

### Setup Environment File
Copy `.env.example` to create your local `.env`:
```bash
# At repository root:
cp .env.example .env

# Optional: inside backend/ for local host executions:
cp .env.example backend/.env
```

### Supported Configuration Variables

| Variable | Default (Dev) | Production Requirement | Description |
| :--- | :--- | :--- | :--- |
| `DJANGO_SETTINGS_MODULE` | `config.settings.development` | `config.settings.production` | Active Django settings module |
| `DJANGO_SECRET_KEY` | `django-insecure-dev-key...` | Cryptographically strong (`>=50` chars) | Core cryptographic signing key |
| `DJANGO_DEBUG` | `True` | **MUST be `False`** (enforced at startup) | Debug mode |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,backend` | Explicit domains (no wildcard `*`) | Allowed HTTP Host headers |
| `DATABASE_URL` | `postgres://amar_school_user:...` | Secure PostgreSQL URL | Primary PostgreSQL database connection string |
| `POSTGRES_DB` | `amar_school_dev` | Institution database name | Database name fallback |
| `POSTGRES_USER` | `amar_school_user` | Strong DB role | Database username fallback |
| `POSTGRES_PASSWORD` | `amar_school_dev_password` | High-entropy password | Database password fallback |
| `POSTGRES_HOST` | `db` (or `localhost`) | DB cluster host | Database hostname |
| `POSTGRES_PORT` | `5432` | `5432` | Database port |
| `DJANGO_LOG_LEVEL` | `INFO` | `INFO` or `WARNING` | Application logging verbosity |
| `CORS_ALLOW_ALL_ORIGINS` | `True` | `False` | Allow local frontend cross-origin requests |

---

## 4. Development Workflows

### Option A: Docker Compose (Recommended)
This workflow provisions both the Django backend and PostgreSQL 16 container with persistent volumes.

All Docker commands must be run from the **repository root**:

```bash
# 1. Start all services in the background
docker compose up -d

# 2. Check service status and health probes
docker compose ps

# 3. Check database connectivity
docker compose exec backend python manage.py check_db

# 4. Run baseline migrations
docker compose exec backend python manage.py migrate

# 5. Execute full test suite with coverage
docker compose exec backend pytest --cov

# 6. View real-time container logs
docker compose logs -f backend

# 7. Stop containers (preserves database data in volume)
docker compose down
```

### Option B: Local Python Development (`backend/.venv/`)
Used when developing or debugging directly on the host machine.

All local Python commands must be executed **inside the `backend/` directory**:

```bash
cd backend

# 1. Create the canonical virtual environment
python3.12 -m venv .venv

# 2. Activate virtual environment
source .venv/bin/activate

# 3. Install dependencies
pip install -r requirements-dev.txt

# 4. Verify system configuration
python manage.py check

# 5. Validate database connectivity (requires PostgreSQL running, e.g. via Docker)
python manage.py check_db

# 6. Apply database migrations
python manage.py migrate

# 7. Run test suite with coverage
pytest --cov

# 8. Run code quality checks
ruff check . && ruff format --check .

# 9. Start development server
python manage.py runserver
```

---

## 5. Health Checks & Observability

The application exposes standard container orchestration probes and request-tracing facilities:

### Health Endpoints

| Endpoint | Method | Success Response | Failure Response | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `/health/live` | `GET` | `200 OK` | `503` | Lightweight process probe. No database or network calls. |
| `/health/ready` | `GET` | `200 OK` | `503 Service Unavailable` | Readiness probe. Validates active PostgreSQL connection with `SELECT 1;`. |
| `/api/v1/` | `GET` | `200 OK` | `500` | Reserved API root returning version and request envelope. |

*Note: Health endpoints are also accessible under `/api/v1/health/live` and `/api/v1/health/ready`.*

#### Example Verification:
```bash
curl -i http://127.0.0.1:8000/health/live
# HTTP/1.1 200 OK
# Cache-Control: max-age=0, no-cache, no-store, must-revalidate, private
# {"status": "healthy", "service": "amar-school-backend", "check": "liveness"}

curl -i http://127.0.0.1:8000/health/ready
# HTTP/1.1 200 OK
# Cache-Control: max-age=0, no-cache, no-store, must-revalidate, private
# {"status": "ready", "service": "amar-school-backend", "dependencies": {"database": "healthy"}}
```

### Security & Sanitization Guarantees
- **Credential Protection:** Health responses never reveal database hostnames, ports, usernames, credentials, or exception tracebacks.
- **Cache-Control:** Both health probes enforce `@never_cache` (`no-cache`, `no-store`, `must-revalidate`).
- **HTTP Methods:** Probes strictly reject non-GET requests (`POST`, `PUT`, `DELETE`) with `405 Method Not Allowed`.

### Structured Logging & Tracing
- **Request Tracing:** `RequestIDMiddleware` generates or propagates an `X-Request-ID` UUID4 header on all requests and responses, injecting `request_id` into Python `logging`.
- **Sensitive Data Redaction:** `SensitiveDataFilter` automatically scrubs passwords, authorization tokens (`Bearer`, `Basic`), secret keys, and database connection credentials from standard output and error streams.
- **Environment Formatting:**
  - `DJANGO_DEBUG=True`: Human-readable formatted console stream: `[{asctime}] [{levelname}] [{name}] [request_id:{request_id}] {message}`.
  - Production: Single-line JSON objects (`JSONFormatter`) for log collector ingestion.

---

## 6. Database Migrations & Conventions

Amar School adheres to **Spec-Driven Development (D06, D12)**:

### Commands
```bash
# Verify connection
python manage.py check_db --wait 30 --interval 2

# Apply migrations
python manage.py migrate

# Inspect migration status
python manage.py showmigrations

# Verify migration consistency / CI drift detection
python manage.py makemigrations --check --dry-run
```

### Migration Conventions
1. **No Premature Domain Tables:** Do not create feature or domain tables (tenancy, users, academics) ahead of their scheduled milestone specifications.
2. **Descriptive Names:** Always supply a clear migration name when generating schema changes.
3. **Immutability:** Never modify or delete migrations that have been merged into `main`.
4. **Clean Baseline:** `makemigrations --check --dry-run` must always report `No changes detected` before committing.

---

## 7. Quality Assurance & Testing

### Running Tests
The test suite runs using `pytest` with `pytest-django` and `pytest-cov`:

```bash
# Single command to run tests with coverage
pytest --cov

# Run specific test file
pytest tests/test_health_checks.py

# Run with verbose output
pytest -v
```

**Coverage Enforcement:** `pyproject.toml` defines `fail_under = 85`. Current baseline coverage is **>95%**.

### Linting & Formatting
Code quality is enforced using `ruff`:

```bash
# Check code style, PEP 8 rules, and formatting
ruff check . && ruff format --check .

# Automatically apply safe fixes and format code
ruff check --fix . && ruff format .
```

---

## 8. Continuous Integration (CI)

Every push and Pull Request targeting `main` automatically triggers the GitHub Actions CI pipeline (`.github/workflows/ci.yml`):

1. **`lint` (Code Quality & Linting):**
   - Environment: Python 3.12 with pip cache.
   - Commands: `ruff check .` & `ruff format --check .`.
2. **`test-and-migrations` (Tests & Migrations):**
   - Environment: Python 3.12 with ephemeral PostgreSQL 16 service container.
   - Commands:
     - `python manage.py check_db --wait 30 --interval 2`
     - `python manage.py check --database default`
     - `python manage.py makemigrations --check --dry-run`
     - `python manage.py migrate`
     - `python manage.py showmigrations`
     - `pytest --cov`
3. **`docker-build` (Docker Container Build):**
   - Environment: Ubuntu latest Docker daemon.
   - Commands:
     - `docker build -t amar-school-backend:ci ./backend`
     - `docker run --rm amar-school-backend:ci python manage.py check`

---

## 9. Troubleshooting Guide

### 1. `port is already allocated` (5432 or 8000)
- **Problem:** A local PostgreSQL instance or previous web server is occupying the port.
- **Resolution:**
  ```bash
  # Check which process is listening on the port:
  sudo lsof -i :5432
  sudo lsof -i :8000

  # Stop competing host services:
  sudo systemctl stop postgresql
  ```

### 2. `Database connection check failed for 'default'`
- **Problem:** Database service is still initializing or credentials differ from `.env`.
- **Resolution:**
  ```bash
  # Check PostgreSQL container logs:
  docker compose logs db

  # Verify connectivity with retry polling:
  docker compose exec backend python manage.py check_db --wait 30 --interval 2
  ```

### 3. `ModuleNotFoundError: No module named 'django'`
- **Problem:** Commands executed from host without activating `backend/.venv/`.
- **Resolution:**
  ```bash
  cd backend
  source .venv/bin/activate
  ```

### 4. `makemigrations --check --dry-run` fails in CI
- **Problem:** Model changes were committed without their corresponding migration file.
- **Resolution:**
  ```bash
  cd backend
  source .venv/bin/activate
  python manage.py makemigrations
  git add apps/*/migrations/
  ```

---

## 10. Pull Request & Git Workflow

- **Branch Naming:** One short-lived feature branch per Linear issue: `feature/<issue-key>-<short-description>`.
- **Merge Policy:** Never push directly to `main`. Never merge your own Pull Request. All PRs require review and approval.
- **Branch Cleanup:** After a PR is merged into `main`, delete the feature branch locally and remotely:
  ```bash
  git checkout main
  git pull origin main
  git branch -d feature/<branch-name>
  git push origin --delete feature/<branch-name>
  ```
