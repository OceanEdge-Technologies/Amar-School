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

# Fast in-memory cache for test execution (avoids requiring live Redis server)
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "amar-school-test-cache",
        "KEY_PREFIX": "as_test",
    }
}

# Celery synchronous in-process test execution
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True

# Deterministic zero-cost local test mocks
STORAGE_BACKEND_TYPE = "local"
SMS_BACKEND = "console"
MUTHOSMS_API_URL = ""
BULKSMSBD_API_KEY = ""
BULKSMSBD_SENDER_ID = ""
SMS_PROVIDER_TYPE = "mock"
AI_PROVIDER_TYPE = "mock"
PUSH_PROVIDER_TYPE = "mock"
EMAIL_BACKEND_TYPE = "locmem"
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
