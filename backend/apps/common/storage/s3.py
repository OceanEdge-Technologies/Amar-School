"""S3 / Cloudflare R2 compatible storage adapter using boto3."""

from typing import BinaryIO, Optional

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

from .interface import BaseStorageService


class S3StorageAdapter(BaseStorageService):
    """Storage adapter for AWS S3 and S3-compatible APIs (Cloudflare R2, MinIO)."""

    def __init__(
        self,
        bucket_name: Optional[str] = None,
        endpoint_url: Optional[str] = None,
        region_name: Optional[str] = None,
        access_key_id: Optional[str] = None,
        secret_access_key: Optional[str] = None,
    ):
        self.bucket_name = bucket_name or getattr(settings, "AWS_STORAGE_BUCKET_NAME", None)
        self.endpoint_url = endpoint_url or getattr(settings, "AWS_S3_ENDPOINT_URL", None)
        self.region_name = region_name or getattr(settings, "AWS_S3_REGION_NAME", "auto")
        self.access_key_id = access_key_id or getattr(settings, "AWS_ACCESS_KEY_ID", None)
        self.secret_access_key = secret_access_key or getattr(
            settings, "AWS_SECRET_ACCESS_KEY", None
        )

        if not self.bucket_name:
            raise ImproperlyConfigured("AWS_STORAGE_BUCKET_NAME must be configured for S3 adapter.")

        self._client = None

    @property
    def client(self):
        if self._client is None:
            try:
                import boto3
                from botocore.config import Config
            except ImportError as err:
                raise ImproperlyConfigured(
                    "boto3 package is required for S3StorageAdapter."
                ) from err

            config = Config(
                signature_version="s3v4",
                s3={"addressing_style": "virtual" if not self.endpoint_url else "path"},
            )
            self._client = boto3.client(
                "s3",
                endpoint_url=self.endpoint_url,
                region_name=self.region_name,
                aws_access_key_id=self.access_key_id,
                aws_secret_access_key=self.secret_access_key,
                config=config,
            )
        return self._client

    def save_file(
        self,
        file_obj: BinaryIO,
        destination_path: str,
        content_type: Optional[str] = None,
    ) -> str:
        clean_key = destination_path.lstrip("/")
        extra_args = {}
        if content_type:
            extra_args["ContentType"] = content_type

        self.client.upload_fileobj(
            Fileobj=file_obj,
            Bucket=self.bucket_name,
            Key=clean_key,
            ExtraArgs=extra_args or None,
        )
        return clean_key

    def generate_presigned_url(
        self,
        file_path: str,
        expires_in: int = 900,
        download_name: Optional[str] = None,
    ) -> str:
        clean_key = file_path.lstrip("/")
        params = {"Bucket": self.bucket_name, "Key": clean_key}
        if download_name:
            params["ResponseContentDisposition"] = f'attachment; filename="{download_name}"'

        url = self.client.generate_presigned_url(
            ClientMethod="get_object",
            Params=params,
            ExpiresIn=expires_in,
        )
        return url

    def delete_file(self, file_path: str) -> bool:
        clean_key = file_path.lstrip("/")
        try:
            self.client.delete_object(Bucket=self.bucket_name, Key=clean_key)
            return True
        except Exception:
            return False

    def file_exists(self, file_path: str) -> bool:
        clean_key = file_path.lstrip("/")
        try:
            self.client.head_object(Bucket=self.bucket_name, Key=clean_key)
            return True
        except Exception:
            return False
