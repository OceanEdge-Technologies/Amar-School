"""Development settings for Amar School."""

from .base import *  # noqa: F403

DEBUG = env.bool("DJANGO_DEBUG", default=True)  # noqa: F405

SECRET_KEY = env(  # noqa: F405
    "DJANGO_SECRET_KEY",
    default="django-insecure-dev-key-amar-school-local",
)

ALLOWED_HOSTS = env.list(  # noqa: F405
    "DJANGO_ALLOWED_HOSTS",
    default=["localhost", "127.0.0.1", "0.0.0.0", "backend"],
)

# CORS configuration for local frontend development
CORS_ALLOW_ALL_ORIGINS = env.bool("CORS_ALLOW_ALL_ORIGINS", default=True)  # noqa: F405
CORS_ALLOW_CREDENTIALS = True

# Local UAT convenience: include the OTP in the request response so the UI can
# show it. This must remain disabled in staging/production.
OTP_DEV_ECHO = env.bool("OTP_DEV_ECHO", default=True)  # noqa: F405
