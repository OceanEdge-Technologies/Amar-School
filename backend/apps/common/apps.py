"""Application configuration for Common foundation components."""

from django.apps import AppConfig


class CommonConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.common"
    verbose_name = "Common Infrastructure & Abstractions"

    def ready(self):
        try:
            from apps.common.cache.signals import register_cache_invalidation_signals

            register_cache_invalidation_signals()
        except Exception:
            pass
