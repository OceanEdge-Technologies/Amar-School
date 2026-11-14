"""Config package for Amar School modular monolith."""

from .celery import app as celery_app

__all__ = ("celery_app",)
