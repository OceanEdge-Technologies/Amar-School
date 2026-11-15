"""Storage abstractions and adapters."""

from .factory import get_storage_service
from .interface import BaseStorageService
from .local import LocalStorageAdapter
from .models import FileCategory, StoredFile
from .s3 import S3StorageAdapter
from .services import FileStorageService, StorageOperationError, StorageServiceError
from .tasks import cleanup_soft_deleted_files_task
from .validators import generate_safe_storage_key, validate_file_upload

__all__ = [
    "BaseStorageService",
    "FileCategory",
    "FileStorageService",
    "LocalStorageAdapter",
    "S3StorageAdapter",
    "StorageOperationError",
    "StorageServiceError",
    "StoredFile",
    "cleanup_soft_deleted_files_task",
    "generate_safe_storage_key",
    "get_storage_service",
    "validate_file_upload",
]
