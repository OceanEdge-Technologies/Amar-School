# Amar School

Amar School is a Bangla-first school and coaching-center management platform for Bangladesh.

## Repository Structure

* `backend/`: Django & Django REST Framework modular-monolith backend.
* `frontend/`: Next.js (App Router), React, and TypeScript frontend (clean rebuild).
* `docs/`: Architecture specifications and runbooks (see [docs/DEVELOPER_RUNBOOK.md](file:///home/samiul/Projects/Amar%20School/docs/DEVELOPER_RUNBOOK.md)).
* `docker-compose.yml`: Multi-container development environment (backend + PostgreSQL 16).

---

## Development Environments

Amar School supports two local workflows:
1. **Docker Compose (Recommended for full stack with PostgreSQL):** Executed from the **repository root**.
2. **Local Python Environment (Single virtual environment at `backend/.venv/`):** Executed from inside the **`backend/`** directory.

---

### Option A: Docker Compose (From Repository Root)

Run these commands from the **repository root** (`/Amar School`):

#### 1. Start Services
```bash
docker compose up -d
```
* **PostgreSQL 16**: `127.0.0.1:5432` (persistent data in volume `amar-school_postgres_data`)
* **Django API Backend**: `http://127.0.0.1:8000/api/v1/`

#### 2. Verify Health
```bash
docker compose ps
curl http://127.0.0.1:8000/health/live
curl http://127.0.0.1:8000/health/ready
curl http://127.0.0.1:8000/api/v1/
```

#### 3. Run Checks Inside Container
```bash
docker compose exec backend python manage.py check --database default
docker compose exec backend python manage.py check_db
docker compose exec backend python manage.py showmigrations
docker compose exec backend pytest
```

#### 4. Stop Services
```bash
docker compose down
```

---

### Option B: Local Python Development (`backend/.venv/`)

All local Python development is standardized to use **exactly one virtual environment** located at `backend/.venv/`.

#### 1. First-Time Setup (From Repository Root)
```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt

# Run initial checks and tests
python manage.py check
pytest
ruff check .
ruff format --check .
```
*(Tip: If using `uv`, you can replace the venv/install commands with `uv venv --python 3.12 .venv && uv pip install -r requirements-dev.txt`).*

#### 2. Subsequent Sessions (Inside `backend/`)
When opening a terminal inside `backend/`:
```bash
# If starting from repository root:
cd backend
source .venv/bin/activate

# If already inside backend/:
source .venv/bin/activate
```

#### 3. Common Development Commands (Inside `backend/` with `.venv` active)
All Python/Django commands are executed directly from inside `backend/`:
```bash
# System configuration & database check
python manage.py check
python manage.py check_db

# Run test suite with coverage
pytest --cov

# Code quality & formatting check (single command)
ruff check . && ruff format --check .

# Database migrations
python manage.py migrate
python manage.py showmigrations
python manage.py makemigrations --check --dry-run

# Start development server
python manage.py runserver
```
Visit http://127.0.0.1:8000/api/v1/

---

## Continuous Integration (CI)

GitHub Actions runs automated quality checks on every push and pull request to `main` (`.github/workflows/ci.yml`):
* **Linting & Code Quality:** `ruff check .` and `ruff format --check .`
* **Test & Migrations:** Tests and baseline migrations against a live PostgreSQL 16 service container, with drift detection (`makemigrations --check --dry-run`).
* **Container Build:** Validates backend Docker image build and smoke checks.

---

## In-Depth Documentation

* [docs/PROJECT_MAP_80_20.md](file:///home/samiul/Projects/Amar%20School/docs/PROJECT_MAP_80_20.md): **Start here after time away.** Codebase map: backend apps, frontend routes, API layer, feature ownership matrix, live-vs-demo status, and an 80/20 troubleshooting/change playbook.
* [docs/UI_TEST_WALKTHROUGH.md](file:///home/samiul/Projects/Amar%20School/docs/UI_TEST_WALKTHROUGH.md): Copy-paste UI test workflow for registration, Head Teacher, Teacher, Authorized Staff, and Student roles with seeded demo accounts.
* [docs/DEVELOPER_RUNBOOK.md](file:///home/samiul/Projects/Amar%20School/docs/DEVELOPER_RUNBOOK.md): Complete local and CI verification runbook, troubleshooting guide, and environment reference.
* [backend/README.md](file:///home/samiul/Projects/Amar%20School/backend/README.md): Domain architecture, settings split, and configuration details.
