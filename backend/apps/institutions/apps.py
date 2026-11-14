from django.apps import AppConfig


class InstitutionsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.institutions"
    verbose_name = "Institutions & Multi-Tenancy"

    def ready(self):
        # Register signals for Celery task context propagation
        import apps.institutions.signals  # noqa: F401
