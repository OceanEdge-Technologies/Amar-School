"""App configuration for guardian communications (OCE-55)."""

from django.apps import AppConfig


class CommunicationsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.communications"
    verbose_name = "Guardian Communications"

    def ready(self):
        from . import handlers  # noqa: F401
