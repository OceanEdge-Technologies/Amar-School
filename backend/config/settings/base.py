"""Base settings for Amar School modular monolith."""

import os
from pathlib import Path

import environ
from celery.schedules import crontab
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent.parent
REPO_ROOT = BASE_DIR.parent

env = environ.Env()

# Look for .env file at specified path, repo root, or backend root
env_file = os.getenv("ENV_FILE")
if env_file and Path(env_file).exists():
    environ.Env.read_env(env_file)
else:
    for candidate in [REPO_ROOT / ".env", BASE_DIR / ".env"]:
        if candidate.exists():
            environ.Env.read_env(candidate)

# Safe default for base/dev, overridden or validated in environment-specific settings
SECRET_KEY = env("DJANGO_SECRET_KEY", default="django-insecure-bootstrap-key-for-dev-only")

DEBUG = False

# Custom tenant header used by the Next.js client for every institution-scoped call.
CORS_ALLOW_HEADERS = (*default_headers, "x-institution-id")

ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["127.0.0.1", "localhost"])

# Application definition
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "corsheaders",
]

LOCAL_APPS = [
    "apps.api.apps.ApiConfig",
    "apps.common.apps.CommonConfig",
    "apps.institutions.apps.InstitutionsConfig",
    "apps.users.apps.UsersConfig",
    "apps.academic.apps.AcademicConfig",
    "apps.students.apps.StudentsConfig",
    "apps.teachers.apps.TeachersConfig",
    "apps.subscriptions.apps.SubscriptionsConfig",
    "apps.communications.apps.CommunicationsConfig",
    "apps.notes.apps.NotesConfig",
    "apps.documents.apps.DocumentsConfig",
    "apps.attendance.apps.AttendanceConfig",
    "apps.exams.apps.ExamsConfig",
    "apps.leaves.apps.LeavesConfig",
    "apps.timetables.apps.TimetablesConfig",
    "apps.feedback.apps.FeedbackConfig",
    "apps.reports.apps.ReportsConfig",
]

AUTH_USER_MODEL = "users.User"

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "apps.api.middleware.RequestIDMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "apps.institutions.middleware.TenantMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# Database configuration: supports DATABASE_URL or individual POSTGRES_* environment variables
if not os.getenv("DATABASE_URL") and os.getenv("POSTGRES_DB") and os.getenv("POSTGRES_USER"):
    pg_user = os.getenv("POSTGRES_USER")
    pg_password = os.getenv("POSTGRES_PASSWORD", "")
    pg_host = os.getenv("POSTGRES_HOST", "localhost")
    pg_port = os.getenv("POSTGRES_PORT", "5432")
    pg_db = os.getenv("POSTGRES_DB")
    auth_part = f"{pg_user}:{pg_password}" if pg_password else pg_user
    os.environ["DATABASE_URL"] = f"postgres://{auth_part}@{pg_host}:{pg_port}/{pg_db}"

DATABASES = {
    "default": env.db(
        "DATABASE_URL",
        default="sqlite:///" + str(BASE_DIR / "db.sqlite3"),
    )
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Internationalization and Timezone (BR-023: Asia/Dhaka)
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Dhaka"
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Django REST Framework configuration
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "apps.users.authentication.TokenAuthentication",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "100/minute",
        "user": "1000/minute",
        "login": "10/minute",
        "otp_request": "30/15m",
        "otp_verify": "10/15m",
        "otp_status": "120/minute",
        "file_upload": "30/minute",
        "bulk_import": "10/hour",
        "sms_dispatch": "20/hour",
    },
    "EXCEPTION_HANDLER": "apps.api.exceptions.api_exception_handler",
}

# Structured Application Logging Configuration
LOG_LEVEL = env("DJANGO_LOG_LEVEL", default="INFO")

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "request_id": {
            "()": "apps.api.logging.RequestIDFilter",
        },
        "sensitive_data": {
            "()": "apps.api.logging.SensitiveDataFilter",
        },
    },
    "formatters": {
        "standard": {
            "format": "[{asctime}] [{levelname}] [{name}] [request_id:{request_id}] {message}",
            "style": "{",
            "datefmt": "%Y-%m-%d %H:%M:%S",
        },
        "json": {
            "()": "apps.api.logging.JSONFormatter",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "standard" if env.bool("DJANGO_DEBUG", default=False) else "json",
            "filters": ["request_id", "sensitive_data"],
        },
    },
    "root": {
        "handlers": ["console"],
        "level": LOG_LEVEL,
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "django.server": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
        "django.request": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
        "django.security": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
        "apps": {
            "handlers": ["console"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
    },
}

# ------------------------------------------------------------------------------
# Redis & Cache Configuration (Django 5 built-in RedisCache)
# ------------------------------------------------------------------------------
REDIS_CACHE_URL = env("REDIS_CACHE_URL", default="redis://127.0.0.1:6380/1")

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": REDIS_CACHE_URL,
        "KEY_PREFIX": "as",
        "TIMEOUT": 300,
    }
}

# ------------------------------------------------------------------------------
# Celery Task Queue Configuration
# ------------------------------------------------------------------------------
CELERY_BROKER_URL = env("REDIS_BROKER_URL", default="redis://127.0.0.1:6379/0")
CELERY_RESULT_BACKEND = env("REDIS_BROKER_URL", default="redis://127.0.0.1:6379/0")
CELERY_TIMEZONE = TIME_ZONE
CELERY_ENABLE_UTC = False
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_SOFT_TIME_LIMIT = 25 * 60  # 25 minutes soft timeout (allows graceful task cleanup)
CELERY_TASK_TIME_LIMIT = 30 * 60  # 30 minutes hard timeout
CELERY_TASK_DEFAULT_QUEUE = "default"

# Reliable worker execution policies (D13, OCE-71)
CELERY_WORKER_PREFETCH_MULTIPLIER = 1  # Fair task dispatch, prevents worker task starvation
CELERY_TASK_ACKS_LATE = True  # Acknowledge task only after successful execution/handling
CELERY_TASK_REJECT_ON_WORKER_LOST = True  # Re-queue task if worker process terminates abruptly
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TASK_EAGER_PROPAGATES = True

# Task routing across dedicated priority queues
CELERY_TASK_ROUTES = {
    "apps.common.outbox.tasks.dispatch_outbox_message": {"queue": "high_priority"},
    "apps.common.outbox.tasks.sweep_pending_outbox_messages": {"queue": "default"},
    "apps.common.tasks.*": {"queue": "default"},
    "apps.common.notifications.tasks.*": {"queue": "bulk"},
    "apps.common.ai.tasks.*": {"queue": "batch"},
}

# Periodic Beat Scheduler Configuration
CELERY_BEAT_SCHEDULE = {
    "sweep-pending-outbox-messages-every-minute": {
        "task": "apps.common.outbox.tasks.sweep_pending_outbox_messages",
        "schedule": 60.0,
    },
    "evaluate-absence-sms-every-5-minutes": {
        "task": "apps.communications.tasks.evaluate_absence_sms",
        "schedule": 300.0,
    },
    "send-monthly-attendance-sms-first-day-0900": {
        "task": "apps.communications.tasks.send_monthly_attendance_sms",
        "schedule": crontab(day_of_month=1, hour=9, minute=0),
    },
}

# ------------------------------------------------------------------------------
# Private Object Storage Configuration (Notes & Restricted Student Documents)
# ------------------------------------------------------------------------------
STORAGE_BACKEND_TYPE = env("STORAGE_BACKEND_TYPE", default="local")
PRIVATE_MEDIA_ROOT = BASE_DIR / "private_media"
PRIVATE_MEDIA_URL = "/api/v1/media/private/"

# S3 / Cloudflare R2 Credentials (required when STORAGE_BACKEND_TYPE='s3')
AWS_ACCESS_KEY_ID = env("AWS_ACCESS_KEY_ID", default=None)
AWS_SECRET_ACCESS_KEY = env("AWS_SECRET_ACCESS_KEY", default=None)
AWS_STORAGE_BUCKET_NAME = env("AWS_STORAGE_BUCKET_NAME", default=None)
AWS_S3_ENDPOINT_URL = env("AWS_S3_ENDPOINT_URL", default=None)
AWS_S3_REGION_NAME = env("AWS_S3_REGION_NAME", default="auto")
AWS_QUERYSTRING_EXPIRE = 900  # 15 minutes presigned URL lifetime

# ------------------------------------------------------------------------------
# External Provider Abstractions & Zero-Cost Local Mocks
# ------------------------------------------------------------------------------
SMS_BACKEND = env("SMS_BACKEND", default="console")
MUTHOSMS_API_URL = env("MUTHOSMS_API_URL", default="")

# BulkSMSBD (https://bulksmsbd.net/developers) — account-level approved sender ID.
BULKSMSBD_API_KEY = env("BULKSMSBD_API_KEY", default="")
BULKSMSBD_SENDER_ID = env("BULKSMSBD_SENDER_ID", default="")
BULKSMSBD_API_URL = env("BULKSMSBD_API_URL", default="https://bulksmsbd.net/api/smsapi")
BULKSMSBD_TYPE = env("BULKSMSBD_TYPE", default="text")
BULKSMSBD_TIMEOUT = env.int("BULKSMSBD_TIMEOUT", default=10)

SMS_PROVIDER_TYPE = env("SMS_PROVIDER_TYPE", default="mock")

EMAIL_HOST = env("EMAIL_HOST", default="")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="noreply@oceanedgetech.com")
EMAIL_BACKEND_TYPE = env("EMAIL_BACKEND_TYPE", default="smtp" if EMAIL_HOST else "console")
EMAIL_BACKEND = env(
    "EMAIL_BACKEND",
    default=(
        "django.core.mail.backends.smtp.EmailBackend"
        if EMAIL_BACKEND_TYPE in {"smtp", "brevo"}
        else "django.core.mail.backends.console.EmailBackend"
    ),
)
EMAIL_TIMEOUT = env.int("EMAIL_TIMEOUT", default=10)

PUSH_PROVIDER_TYPE = env("PUSH_PROVIDER_TYPE", default="mock")
AI_PROVIDER_TYPE = env("AI_PROVIDER_TYPE", default="mock")

# ------------------------------------------------------------------------------
# OTP & Challenge Verification Configuration (AUTH-002, AUTH-003, AUTH-005, DEC-07)
# ------------------------------------------------------------------------------
OTP_LENGTH = env.int("OTP_LENGTH", default=6)
# Minimum single-message validity window. The full challenge lifetime is
# controlled by OTP_MAX_TOTAL_LIFETIME_SECONDS so the same code can be resent.
OTP_EXPIRY_SECONDS = env.int("OTP_EXPIRY_SECONDS", default=300)  # 5 minutes
OTP_RESEND_COOLDOWN_SECONDS = env.int("OTP_RESEND_COOLDOWN_SECONDS", default=300)  # 5 minutes
OTP_MAX_SEND_ATTEMPTS = env.int("OTP_MAX_SEND_ATTEMPTS", default=3)
OTP_MAX_TOTAL_LIFETIME_SECONDS = env.int("OTP_MAX_TOTAL_LIFETIME_SECONDS", default=900)
OTP_PROVIDER_FAILURE_RETRY_SECONDS = env.int("OTP_PROVIDER_FAILURE_RETRY_SECONDS", default=10)
OTP_DELIVERY_STUCK_SECONDS = env.int("OTP_DELIVERY_STUCK_SECONDS", default=120)
# Optional dedicated secret for deterministic OTP derivation. Falls back to
# DJANGO_SECRET_KEY when unset. Rotating it invalidates pending OTP codes.
OTP_DERIVATION_SECRET = env("OTP_DERIVATION_SECRET", default="")
# A user who proved possession of the OTP has confirmed handset delivery. This
# setting is reserved for future provider delivery-report grace handling.
OTP_VERIFY_REPLAY_GRACE_SECONDS = env.int("OTP_VERIFY_REPLAY_GRACE_SECONDS", default=120)
OTP_MAX_ATTEMPTS = env.int("OTP_MAX_ATTEMPTS", default=5)  # 5 attempts lockout
OTP_TOKEN_EXPIRY_SECONDS = env.int("OTP_TOKEN_EXPIRY_SECONDS", default=900)  # 15 minutes
# Development-only: echo the OTP in the request response so a tester can
# complete the UI flow without reading backend logs. Keep False in production.
OTP_DEV_ECHO = env.bool("OTP_DEV_ECHO", default=False)

# ------------------------------------------------------------------------------
# Authentication, Session & Token Lifecycle Configuration (AUTH-006, SEC-004, SEC-006, D08)
# ------------------------------------------------------------------------------
AUTH_ACCESS_TOKEN_LIFETIME = env.int("AUTH_ACCESS_TOKEN_LIFETIME", default=900)  # 15 minutes
AUTH_REFRESH_TOKEN_LIFETIME = env.int("AUTH_REFRESH_TOKEN_LIFETIME", default=604800)  # 7 days
AUTH_LOGIN_MAX_FAILED_ATTEMPTS = env.int("AUTH_LOGIN_MAX_FAILED_ATTEMPTS", default=5)
AUTH_LOGIN_LOCKOUT_SECONDS = env.int("AUTH_LOGIN_LOCKOUT_SECONDS", default=1800)  # 30 minutes
AUTH_COOKIE_NAME_ACCESS = "access_token"
AUTH_COOKIE_NAME_REFRESH = "refresh_token"
AUTH_COOKIE_SAMESITE = "Lax"
AUTH_COOKIE_SECURE = env.bool("AUTH_COOKIE_SECURE", default=False)
AUTH_COOKIE_HTTPONLY = True


# Payment gateway (DEC-04): provider-neutral. Only the mock adapter exists
# until the owner selects and contracts a real provider.
PAYMENT_GATEWAY = env("PAYMENT_GATEWAY", default="mock")
PAYMENT_WEBHOOK_SECRET = env("PAYMENT_WEBHOOK_SECRET", default="")
PAYMENT_CHECKOUT_BASE_URL = env(
    "PAYMENT_CHECKOUT_BASE_URL", default="https://payments.local/checkout"
)

# EPS (Easy Payment System) merchant credentials — set PAYMENT_GATEWAY=eps to use.
EPS_API_BASE = env("EPS_API_BASE", default="https://pgapi.eps.com.bd")
EPS_MERCHANT_ID = env("EPS_MERCHANT_ID", default="")
EPS_STORE_ID = env("EPS_STORE_ID", default="")
EPS_HASH_KEY = env("EPS_HASH_KEY", default="")
EPS_USERNAME = env("EPS_USERNAME", default="")
EPS_PASSWORD = env("EPS_PASSWORD", default="")

# Public application origin used for payment return redirects.
APP_BASE_URL = env("APP_BASE_URL", default="http://localhost:3000")
