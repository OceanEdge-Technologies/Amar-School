"""Storage abstractions and adapters."""

from .factory import get_storage_service
from .interface import BaseStorageService

__all__ = ["BaseStorageService", "get_storage_service"]
