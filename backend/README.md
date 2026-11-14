# Amar School — Backend

Modular-monolith backend application for Amar School management system, built using Python 3.12+, Django 5.x, and Django REST Framework.

## Architecture & Layout

```
backend/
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

## Running with Docker (Recommended)

From the repository root:
```bash
docker compose up -d
```
Visit http://127.0.0.1:8000/api/v1/

---

## Local Development (Direct Environment)

### 1. Prerequisites
* Python 3.12+
* `uv` (recommended) or standard `python3 -m venv`

### 2. Setup Virtual Environment
From repository root:
```bash
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install -r backend/requirements-dev.txt
```
*(Alternatively, create `.venv` inside `backend/` using `cd backend && uv venv --python 3.12 .venv && source .venv/bin/activate && uv pip install -r requirements-dev.txt`)*

### 3. Verify System Configuration
From repository root:
```bash
.venv/bin/python backend/manage.py check
```
Or from `backend/`:
```bash
cd backend
python manage.py check
```

### 4. Run Automated Tests
From repository root:
```bash
.venv/bin/pytest backend
```
Or from `backend/`:
```bash
cd backend
pytest
```

### 5. Run Linter & Formatter
```bash
.venv/bin/ruff check backend
.venv/bin/ruff format --check backend
```

### 6. Run Local Development Server
```bash
cd backend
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
