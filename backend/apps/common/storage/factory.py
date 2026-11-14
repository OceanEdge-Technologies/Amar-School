"""Factory for obtaining configured storage adapter."""

from django.conf import settings

from .interface import BaseStorageService
from .local import LocalStorageAdapter
from .s3 import S3StorageAdapter


def get_storage_service() -> BaseStorageService:
    """Return the active storage adapter according to settings.STORAGE_BACKEND_TYPE."""
    backend_type = getattr(settings, "STORAGE_BACKEND_TYPE", "local").lower()

    if backend_type == "s3":
        return S3StorageAdapter()

    return LocalStorageAdapter()
