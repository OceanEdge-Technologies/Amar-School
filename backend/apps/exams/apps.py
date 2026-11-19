"""App configuration for exam and assessment setup (OCE-41 / M5.5)."""

from django.apps import AppConfig


class ExamsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.exams"
    verbose_name = "Exams & Assessments"
