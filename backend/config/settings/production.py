"""Production settings for Amar School."""

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F403

# Strictly enforce DEBUG=False in production
if env.bool("DJANGO_DEBUG", default=False):  # noqa: F405
    raise ImproperlyConfigured(
        "DJANGO_DEBUG must be False in production environments. "
        "Never run production with debug mode enabled."
    )
DEBUG = False

# Validate SECRET_KEY
secret_key = env("DJANGO_SECRET_KEY", default=None)  # noqa: F405
if not secret_key:
    raise ImproperlyConfigured("DJANGO_SECRET_KEY environment variable is required in production.")
if secret_key.startswith("django-insecure-") or len(secret_key) < 50:
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY in production must be a secure, non-default key "
        "with at least 50 characters."
    )
SECRET_KEY = secret_key

# Validate ALLOWED_HOSTS
allowed_hosts = env.list("DJANGO_ALLOWED_HOSTS", default=[])  # noqa: F405
if not allowed_hosts:
    raise ImproperlyConfigured(
        "DJANGO_ALLOWED_HOSTS environment variable is required in production."
    )
if "*" in allowed_hosts:
    raise ImproperlyConfigured("DJANGO_ALLOWED_HOSTS cannot contain wildcard '*' in production.")
ALLOWED_HOSTS = allowed_hosts

# Validate DATABASE_URL (must be PostgreSQL in production)
database_url = env("DATABASE_URL", default=None)  # noqa: F405
if not database_url:
    raise ImproperlyConfigured("DATABASE_URL environment variable is required in production.")
DATABASES = {"default": env.db("DATABASE_URL")}  # noqa: F405
db_engine = DATABASES["default"].get("ENGINE", "")
if "sqlite" in db_engine:
    raise ImproperlyConfigured(
        "Production database cannot use SQLite. "
        "A valid PostgreSQL DATABASE_URL must be configured."
    )

# Behind a TLS-terminating reverse proxy (Caddy), Django must trust the
# forwarded scheme so is_secure()/CSRF checks behave correctly.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Origins allowed to submit unsafe requests over HTTPS (comma-separated env).
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])  # noqa: F405

# Security hardening headers and cookies
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_SSL_REDIRECT = env.bool("DJANGO_SECURE_SSL_REDIRECT", default=True)  # noqa: F405
SESSION_COOKIE_SECURE = env.bool("DJANGO_SESSION_COOKIE_SECURE", default=True)  # noqa: F405
CSRF_COOKIE_SECURE = env.bool("DJANGO_CSRF_COOKIE_SECURE", default=True)  # noqa: F405
SECURE_HSTS_SECONDS = env.int("DJANGO_SECURE_HSTS_SECONDS", default=31536000)  # noqa: F405 # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

# Validate Redis configuration in production
redis_broker_url = env("REDIS_BROKER_URL", default=None)  # noqa: F405
if not redis_broker_url:
    raise ImproperlyConfigured("REDIS_BROKER_URL environment variable is required in production.")

# Validate Storage configuration in production
if STORAGE_BACKEND_TYPE == "s3":  # noqa: F405
    missing_s3_keys = [
        key
        for key in ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_STORAGE_BUCKET_NAME"]
        if not env(key, default=None)  # noqa: F405
    ]
    if missing_s3_keys:
        raise ImproperlyConfigured(f"Production S3 storage requires: {', '.join(missing_s3_keys)}.")
