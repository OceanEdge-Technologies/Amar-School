# Amar School

Amar School is a Bangla-first school and coaching-center management platform for Bangladesh.

## Repository Structure

* `backend/`: Django & Django REST Framework modular-monolith backend.
* `frontend/`: Next.js (App Router), React, and TypeScript frontend (clean rebuild).
* `docs/`: Architecture specifications and runbooks.
* `docker-compose.yml`: Multi-container development environment (backend + PostgreSQL 16).

---

## Quick Start (Docker Environment)

### 1. Start Services
```bash
docker compose up -d
```
* **PostgreSQL 16**: `127.0.0.1:5432` (persistent volume `amar-school_postgres_data`)
* **Django API Backend**: `http://127.0.0.1:8000/api/v1/`

### 2. Verify Health
```bash
docker compose ps
curl http://127.0.0.1:8000/api/v1/
```

### 3. Run Checks Inside Container
```bash
docker compose exec backend python manage.py check --database default
docker compose exec backend pytest
```

### 4. Stop Services
```bash
docker compose down
```

---

## Local Development (Without Docker)

See [backend/README.md](file:///home/samiul/Projects/Amar%20School/backend/README.md) for direct Python virtual environment setup, linting, and local test execution.
