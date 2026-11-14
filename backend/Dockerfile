# Development Dockerfile for Amar School Backend
FROM python:3.12-slim

# Prevent Python from writing .pyc files and enable unbuffered logging
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install pinned Python dependencies
# All dependencies (including psycopg[binary] and ruff) have pre-built binary wheels
COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt

# Copy application source code
COPY . /app

EXPOSE 8000

# Container liveness check on dedicated health endpoint using Python standard library
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health/live')" || exit 1

CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
