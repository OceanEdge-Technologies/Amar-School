"""Background asynchronous tasks for storage management and cleanup (M4.2, OCE-72)."""

from __future__ import annotations

import logging
from datetime import timedelta

from django.utils import timezone

from apps.common.audit.models import AuditSource
from apps.common.audit.services import record_audit_event
from apps.common.tasks.decorators import shared_tenant_task

from .models import StoredFile
from .services import FileStorageService

logger = logging.getLogger("apps.common.storage.tasks")


@shared_tenant_task(
    name="apps.common.storage.tasks.cleanup_soft_deleted_files_task",
    queue="bulk",
    tenant_required=False,
)
def cleanup_soft_deleted_files_task(
    self,
    institution_id: int | None = None,
    retention_days: int = 30,
) -> dict[str, int]:
    """Physically purge soft-deleted files that exceed retention threshold.

    Args:
        institution_id: Optional institution ID to restrict purge scope.
        retention_days: Days after soft deletion before physical destruction (default 30).

    Returns:
        Summary dict of purged and failed count.
    """
    cutoff = timezone.now() - timedelta(days=retention_days)
    qs = StoredFile.all_objects.filter(is_deleted=True, deleted_at__lte=cutoff)

    if institution_id is not None:
        qs = qs.filter(institution_id=institution_id)

    purged_count = 0
    failed_count = 0

    for file_record in qs.iterator(chunk_size=100):
        try:
            success = FileStorageService.purge_physical_file(file_record)
            if success:
                record_audit_event(
                    action_code="file.physically_purged",
                    entity_type="stored_file",
                    entity_id=str(file_record.id),
                    institution=file_record.institution,
                    source=AuditSource.JOB,
                    metadata={
                        "storage_key": file_record.storage_key,
                        "filename": file_record.original_filename,
                        "retention_days": retention_days,
                    },
                )
                file_record.delete()
                purged_count += 1
            else:
                failed_count += 1
        except Exception as exc:
            logger.error("Failed to purge StoredFile %s: %s", file_record.id, exc, exc_info=True)
            failed_count += 1

    logger.info(
        "Completed file cleanup task: purged=%d, failed=%d (cutoff=%s)",
        purged_count,
        failed_count,
        cutoff.isoformat(),
    )
    return {"purged": purged_count, "failed": failed_count}
