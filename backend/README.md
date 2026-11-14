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

---

## 1. Running with Docker (Recommended)

From the repository root:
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

---

## 2. Local Host Development (Root `.venv`)

The standard repository virtual environment is located at the project root (`.venv`).

### Setup from Repository Root
```bash
# Create and activate root virtual environment
uv venv --python 3.12 .venv
source .venv/bin/activate

# Install development dependencies
uv pip install -r backend/requirements-dev.txt
```

### Verification & Testing
Once activated:
```bash
# Verify Django system check
python backend/manage.py check

# Run automated tests
pytest backend

# Lint and format checks
ruff check backend
ruff format --check backend

# Start local development server
python backend/manage.py runserver
```

*(Note: If working directly inside the `backend/` directory with the virtual environment activated, you can also run `python manage.py check`, `pytest`, and `ruff check .` directly).*
