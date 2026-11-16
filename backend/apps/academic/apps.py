"""Django AppConfig for Academic Structure (OCE-37)."""

from django.apps import AppConfig


class AcademicConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.academic"
    verbose_name = "Academic Structure"
