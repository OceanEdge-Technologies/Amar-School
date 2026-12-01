"""Validate required production environment variable names without printing values."""

from __future__ import annotations

import os

from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Validate production configuration names safely (no secret values are printed)."

    def handle(self, *args, **options):
        required = [
            "DJANGO_SECRET_KEY",
            "DJANGO_ALLOWED_HOSTS",
            "DATABASE_URL",
            "REDIS_BROKER_URL",
            "REDIS_CACHE_URL",
        ]

        if os.getenv("EMAIL_BACKEND_TYPE", "").lower() in {"smtp", "brevo"} or os.getenv(
            "EMAIL_HOST"
        ):
            required += [
                "EMAIL_HOST",
                "EMAIL_HOST_USER",
                "EMAIL_HOST_PASSWORD",
                "DEFAULT_FROM_EMAIL",
            ]

        if os.getenv("STORAGE_BACKEND_TYPE", "local").lower() == "s3":
            required += ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_STORAGE_BUCKET_NAME"]

        sms_backend = os.getenv("SMS_BACKEND", "console").lower()
        if sms_backend == "muthosms":
            required.append("MUTHOSMS_API_URL")
        elif sms_backend == "bulksmsbd":
            required += ["BULKSMSBD_API_KEY", "BULKSMSBD_SENDER_ID"]

        missing = [name for name in required if not os.getenv(name, "").strip()]
        if missing:
            raise CommandError(
                "Missing required production configuration: " + ", ".join(sorted(set(missing)))
            )

        if os.getenv("DJANGO_DEBUG", "False").lower() in {"1", "true", "yes", "on"}:
            raise CommandError("DJANGO_DEBUG must be False in production.")

        if "*" in os.getenv("DJANGO_ALLOWED_HOSTS", ""):
            raise CommandError("DJANGO_ALLOWED_HOSTS must not contain a wildcard in production.")

        self.stdout.write(self.style.SUCCESS("Production environment configuration is complete."))
