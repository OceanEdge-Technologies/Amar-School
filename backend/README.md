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
│   └── api/                 # Versioned API entrypoint (/api/v1/)
│       ├── apps.py
│       ├── urls.py
│       ├── views.py
│       └── tests/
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

# Run automated test suite
pytest

# Lint and format checks
ruff check .
ruff format --check .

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
docker compose exec backend pytest
```

Stop containers:
```bash
docker compose down
```
