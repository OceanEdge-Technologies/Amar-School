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
├── manage.py
├── pyproject.toml           # Tool & packaging configuration (pytest, ruff)
├── requirements.txt         # Pinned production dependencies
└── requirements-dev.txt     # Development and test dependencies
```

## Getting Started (Clean Checkout)

### 1. Prerequisites
* Python 3.12+
* `uv` (recommended) or standard `python3 -m venv`

### 2. Setup Virtual Environment
```bash
cd backend
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install -r requirements-dev.txt
```

### 3. Verify System Configuration
```bash
python manage.py check
```

### 4. Run Automated Tests
```bash
pytest
```

### 5. Run Linter & Formatter Checks
```bash
ruff check .
ruff format --check .
```

### 6. Run Local Development Server
```bash
python manage.py runserver
```
Visit http://127.0.0.1:8000/api/v1/ to inspect the reserved API root endpoint:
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

