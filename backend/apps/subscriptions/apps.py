"""App configuration for subscription plans and entitlements (OCE-50)."""

from django.apps import AppConfig


class SubscriptionsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.subscriptions"
    verbose_name = "Subscription Plans & Entitlements"
