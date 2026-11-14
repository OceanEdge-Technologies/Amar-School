# Amar School

Amar School is a Bangla-first school and coaching-center management platform for Bangladesh.

## Repository Structure

* `backend/`: Django & Django REST Framework modular-monolith backend.
* `frontend/`: Next.js (App Router), React, and TypeScript frontend (clean rebuild).
* `docs/`: Architecture specifications and runbooks.
* `docker-compose.yml`: Multi-container development environment (backend + PostgreSQL 16).

---

## Development Environments

You can run and develop Amar School either via **Docker Compose** (recommended, includes PostgreSQL) or directly in a **Local Python Environment** using the root virtual environment.

---

### Option A: Docker Environment (Recommended)

#### 1. Start Services
```bash
docker compose up -d
```
* **PostgreSQL 16**: `127.0.0.1:5432` (persistent data in volume `amar-school_postgres_data`)
* **Django API Backend**: `http://127.0.0.1:8000/api/v1/`

#### 2. Verify Health
```bash
docker compose ps
curl http://127.0.0.1:8000/api/v1/
```

#### 3. Run Checks Inside Container
```bash
docker compose exec backend python manage.py check --database default
docker compose exec backend pytest
```

#### 4. Stop Services
```bash
docker compose down
```

---

### Option B: Local Python Environment (Root `.venv`)

#### 1. Setup Virtual Environment
From the repository root:
```bash
# Using uv (fastest)
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install -r backend/requirements-dev.txt

# Or using standard python
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements-dev.txt
```

#### 2. Run System Check & Tests
Once `.venv` is activated:
```bash
# Check Django configuration
python backend/manage.py check

# Run automated test suite
pytest backend

# Run code linter & formatter
ruff check backend
ruff format --check backend
```

#### 3. Run Local Development Server
```bash
python backend/manage.py runserver
```
Visit http://127.0.0.1:8000/api/v1/

---

## Detailed Documentation

See [backend/README.md](file:///home/samiul/Projects/Amar%20School/backend/README.md) for backend architectural details, settings configuration, and domain layout.
