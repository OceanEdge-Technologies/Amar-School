"""App configuration for leave workflows (OCE-46 / M5.10)."""

from django.apps import AppConfig


class LeavesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.leaves"
    verbose_name = "Leave Management"
