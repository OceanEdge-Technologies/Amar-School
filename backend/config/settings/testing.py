"""Testing settings for Amar School."""

from .base import *  # noqa: F403

DEBUG = False

SECRET_KEY = "django-insecure-test-secret-key-amar-school"

ALLOWED_HOSTS = ["*"]

# Fast in-memory SQLite database for testing baseline configuration
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

# Fast password hasher for test execution
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]
