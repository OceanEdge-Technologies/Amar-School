"""App configuration for analytics and reports (OCE-49 / M5.13)."""

from django.apps import AppConfig


class ReportsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.reports"
    verbose_name = "Analytics & Reports"
