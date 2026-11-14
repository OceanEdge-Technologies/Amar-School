"""Local filesystem storage adapter with HMAC-signed expiring download URLs."""

import hashlib
import hmac
import os
import time
from pathlib import Path
from typing import BinaryIO, Optional
from urllib.parse import urlencode

from django.conf import settings

from .interface import BaseStorageService


class LocalStorageAdapter(BaseStorageService):
    """Stores files locally on disk and generates time-limited HMAC-signed URLs."""

    def __init__(self, base_dir: Optional[Path] = None, base_url: Optional[str] = None):
        self.base_dir = Path(base_dir or settings.PRIVATE_MEDIA_ROOT)
        self.base_url = base_url or getattr(settings, "PRIVATE_MEDIA_URL", "/api/v1/media/private/")
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _resolve_safe_path(self, destination_path: str) -> Path:
        """Resolve destination path and prevent directory traversal."""
        clean_rel = os.path.normpath(destination_path).lstrip("/")
        target_path = (self.base_dir / clean_rel).resolve()
        if not str(target_path).startswith(str(self.base_dir.resolve())):
            raise ValueError(f"Path traversal detected: {destination_path}")
        return target_path

    def save_file(
        self,
        file_obj: BinaryIO,
        destination_path: str,
        content_type: Optional[str] = None,
    ) -> str:
        target_path = self._resolve_safe_path(destination_path)
        target_path.parent.mkdir(parents=True, exist_ok=True)

        with open(target_path, "wb") as dest:
            if hasattr(file_obj, "chunks"):
                for chunk in file_obj.chunks():
                    dest.write(chunk)
            else:
                data = file_obj.read()
                dest.write(data if isinstance(data, bytes) else data.encode("utf-8"))

        clean_path = os.path.normpath(destination_path).lstrip("/")
        return clean_path

    def generate_presigned_url(
        self,
        file_path: str,
        expires_in: int = 900,
        download_name: Optional[str] = None,
    ) -> str:
        clean_path = os.path.normpath(file_path).lstrip("/")
        expires_at = int(time.time()) + expires_in
        signature = self.create_signature(clean_path, expires_at)

        params = {
            "expires": expires_at,
            "sig": signature,
        }
        if download_name:
            params["filename"] = download_name

        query = urlencode(params)
        base = self.base_url.rstrip("/")
        return f"{base}/{clean_path}?{query}"

    def delete_file(self, file_path: str) -> bool:
        try:
            target_path = self._resolve_safe_path(file_path)
            if target_path.is_file():
                target_path.unlink()
                return True
            return False
        except Exception:
            return False

    def file_exists(self, file_path: str) -> bool:
        try:
            target_path = self._resolve_safe_path(file_path)
            return target_path.is_file()
        except Exception:
            return False

    @staticmethod
    def create_signature(file_path: str, expires_at: int) -> str:
        """Create HMAC-SHA256 signature for URL authentication."""
        secret = settings.SECRET_KEY.encode("utf-8")
        payload = f"{file_path}:{expires_at}".encode("utf-8")
        return hmac.new(secret, payload, hashlib.sha256).hexdigest()

    @classmethod
    def verify_signature(cls, file_path: str, expires_at: int, signature: str) -> bool:
        """Verify signature and expiration."""
        if time.time() > expires_at:
            return False
        expected = cls.create_signature(file_path, expires_at)
        return hmac.compare_digest(expected, signature)
