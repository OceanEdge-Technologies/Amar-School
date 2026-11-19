"""App configuration for teacher feedback (OCE-53 / M5.17)."""

from django.apps import AppConfig


class FeedbackConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.feedback"
    verbose_name = "Teacher Feedback & Observations"
