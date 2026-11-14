"""Abstract storage service interface."""

from abc import ABC, abstractmethod
from typing import BinaryIO, Optional


class BaseStorageService(ABC):
    """Interface defining operations for private and public object storage."""

    @abstractmethod
    def save_file(
        self,
        file_obj: BinaryIO,
        destination_path: str,
        content_type: Optional[str] = None,
    ) -> str:
        """Save a file stream to storage and return its canonical storage path."""
        pass

    @abstractmethod
    def generate_presigned_url(
        self,
        file_path: str,
        expires_in: int = 900,
        download_name: Optional[str] = None,
    ) -> str:
        """Generate a time-limited presigned download URL."""
        pass

    @abstractmethod
    def delete_file(self, file_path: str) -> bool:
        """Delete a file from storage."""
        pass

    @abstractmethod
    def file_exists(self, file_path: str) -> bool:
        """Check whether a file exists in storage."""
        pass
