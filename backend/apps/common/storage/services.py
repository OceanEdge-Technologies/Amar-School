"""Domain service layer for private file storage, retrieval, and lifecycle management (M4.2, OCE-72).

Enforces:
- Strict tenant scoping on all file records.
- Pre-upload validation (size, extension, magic bytes, SHA-256).
- Safe key generation preventing path traversal.
- Provider-neutral storage adapter integration (local HMAC or S3/R2).
- Audit event recording for upload, download link generation, and deletion.
"""

from __future__ import annotations

import logging
from typing import Any, BinaryIO

from django.db import transaction
from django.utils import timezone

from apps.common.audit.models import AuditSource
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, User

from .factory import get_storage_service
from .models import StoredFile
from .quota import check_storage_quota
from .validators import generate_safe_storage_key, validate_file_upload

logger = logging.getLogger("apps.common.storage")


class StorageServiceError(Exception):
    """Base exception for file storage operations."""


class StorageOperationError(StorageServiceError):
    """Raised when underlying storage adapter fails to read/write/delete."""


class StorageFileNotFoundError(StorageServiceError):
    """Raised when requested file record or physical file is missing."""


class FileStorageService:
    """Orchestrates private file operations, validation, storage adapter, and audit records."""

    @classmethod
    def store_file(
        cls,
        *,
        file_obj: BinaryIO,
        institution: Institution,
        category: str,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        description: str = "",
        original_filename: str | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> StoredFile:
        """Validate, store, and record metadata for a private uploaded file.

        Args:
            file_obj: Uploaded file stream.
            institution: Tenant institution owning the file.
            category: FileCategory classification.
            actor_user: User uploading the file.
            actor_membership: Institution membership of the uploader.
            description: Optional descriptive text.
            original_filename: Optional explicit filename.
            request_id: Request correlation ID for audit logging.
            ip_address: Client IP for audit logging.

        Returns:
            Newly created StoredFile instance.

        Raises:
            ValidationError: If validation fails.
            StorageOperationError: If writing to the storage adapter fails.
        """
        # 1. Validate file (size limits, extension, magic bytes, sha256 checksum)
        clean_filename, mime_type, size_bytes, checksum = validate_file_upload(
            file_obj=file_obj,
            category=category,
            original_filename=original_filename,
        )

        # 2. Generate safe tenant-scoped storage key
        storage_key = generate_safe_storage_key(
            institution_id=institution.id,
            category=category,
            filename=clean_filename,
        )

        # 3. Serialise quota-checked uploads per institution. The transaction
        # holds the institution lock until metadata commits, so two concurrent
        # uploads cannot both consume the remaining allowance (D79).
        with transaction.atomic():
            Institution.objects.select_for_update().get(pk=institution.pk)
            check_storage_quota(institution, size_bytes)

            # 4. Store to backend adapter (only after the quota check passes)
            adapter = get_storage_service()
            try:
                saved_path = adapter.save_file(
                    file_obj=file_obj,
                    destination_path=storage_key,
                    content_type=mime_type,
                )
            except Exception as exc:
                logger.error(
                    "Storage adapter failed to save file: path=%s, error=%s",
                    storage_key,
                    str(exc),
                    exc_info=True,
                )
                raise StorageOperationError(
                    f"Failed to store file in storage backend: {exc}"
                ) from exc

            # 5. Save metadata record and audit log
            try:
                stored_file = StoredFile.all_objects.create(
                    institution=institution,
                    storage_key=saved_path,
                    original_filename=clean_filename,
                    file_category=category,
                    detected_mime_type=mime_type,
                    size_bytes=size_bytes,
                    checksum_sha256=checksum,
                    uploaded_by=actor_user,
                    uploaded_by_membership=actor_membership,
                    description=description or "",
                    is_deleted=False,
                )

                record_audit_event(
                    action_code="file.uploaded",
                    entity_type="stored_file",
                    entity_id=str(stored_file.id),
                    institution=institution,
                    actor_user=actor_user,
                    actor_membership=actor_membership,
                    source=AuditSource.API,
                    ip_address=ip_address,
                    request_id=request_id,
                    metadata={
                        "category": category,
                        "filename": clean_filename,
                        "size_bytes": size_bytes,
                        "mime_type": mime_type,
                        "checksum_sha256": checksum,
                    },
                )
            except Exception:
                # If database commit fails, attempt cleanup of written object
                logger.critical(
                    "Database error saving StoredFile; attempting storage rollback: %s",
                    storage_key,
                )
                try:
                    adapter.delete_file(saved_path)
                except Exception:
                    logger.exception("Failed to delete orphaned storage key: %s", saved_path)
                raise

        return stored_file

    @classmethod
    def get_presigned_download_url(
        cls,
        *,
        stored_file: StoredFile,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        expires_in: int = 900,
        request: Any = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> dict[str, Any]:
        """Generate a secure, time-limited presigned or HMAC-signed download URL.

        Args:
            stored_file: StoredFile instance.
            actor_user: User generating the download link.
            actor_membership: Membership of the actor.
            expires_in: Link validity in seconds (default: 900 / 15 minutes).
            request: Optional DRF/Django request to build absolute URL for local adapter.
            request_id: Tracing correlation ID.
            ip_address: Client IP address.

        Returns:
            dict containing:
                - download_url: Expiring URL string
                - expires_in: Seconds until expiration
                - expires_at: ISO 8601 timestamp string
                - original_filename: Original file display name
                - file_id: UUID of the file
        """
        if stored_file.is_deleted:
            raise StorageFileNotFoundError("Cannot download a deleted file.")

        adapter = get_storage_service()
        url = adapter.generate_presigned_url(
            file_path=stored_file.storage_key,
            expires_in=expires_in,
            download_name=stored_file.original_filename,
        )

        if request is not None and url.startswith("/"):
            url = request.build_absolute_uri(url)

        expires_at = timezone.now() + timezone.timedelta(seconds=expires_in)

        # Audit event for download access
        record_audit_event(
            action_code="file.download_url_generated",
            entity_type="stored_file",
            entity_id=str(stored_file.id),
            institution=stored_file.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            source=AuditSource.API,
            ip_address=ip_address,
            request_id=request_id,
            metadata={
                "category": stored_file.file_category,
                "filename": stored_file.original_filename,
                "expires_in": expires_in,
            },
        )

        return {
            "file_id": str(stored_file.id),
            "download_url": url,
            "expires_in": expires_in,
            "expires_at": expires_at.isoformat(),
            "original_filename": stored_file.original_filename,
            "file_category": stored_file.file_category,
            "size_bytes": stored_file.size_bytes,
        }

    @classmethod
    def soft_delete_file(
        cls,
        *,
        stored_file: StoredFile,
        actor_user: User | None = None,
        actor_membership: InstitutionMembership | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> None:
        """Mark a file as soft-deleted and record an audit log."""
        if stored_file.is_deleted:
            return

        stored_file.soft_delete(user=actor_user)

        record_audit_event(
            action_code="file.deleted",
            entity_type="stored_file",
            entity_id=str(stored_file.id),
            institution=stored_file.institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            source=AuditSource.API,
            ip_address=ip_address,
            request_id=request_id,
            metadata={
                "category": stored_file.file_category,
                "filename": stored_file.original_filename,
                "storage_key": stored_file.storage_key,
            },
        )

    @classmethod
    def purge_physical_file(cls, stored_file: StoredFile) -> bool:
        """Physically remove the object from storage backend (used by background task)."""
        adapter = get_storage_service()
        try:
            success = adapter.delete_file(stored_file.storage_key)
            return success
        except Exception as exc:
            logger.error(
                "Failed to purge physical file %s: %s",
                stored_file.storage_key,
                exc,
                exc_info=True,
            )
            return False
