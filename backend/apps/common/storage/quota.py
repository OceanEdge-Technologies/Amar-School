"""Plan-based private storage usage and quota enforcement (D79 / OCE-149).

Usage is always derived from non-deleted ``StoredFile`` rows, so there are no
drifting counters: soft deletion immediately lowers usage, and tenant scoping
comes from the institution id in every query.
"""

from __future__ import annotations

from django.db.models import Sum

from apps.institutions.models import Institution
from apps.subscriptions.constants import (
    DEFAULT_STORAGE_LIMIT_BYTES,
    STORAGE_LIMIT_BY_PLAN,
)
from apps.subscriptions.exceptions import StorageQuotaExceeded
from apps.subscriptions.models import AssignmentStatus, InstitutionPlanAssignment

from .models import StoredFile


def get_storage_usage(institution: Institution) -> int:
    """Return the exact bytes used by active (non-deleted) files."""
    if institution is None or not getattr(institution, "id", None):
        return 0
    total = StoredFile.all_objects.filter(
        institution_id=institution.id,
        is_deleted=False,
    ).aggregate(total=Sum("size_bytes"))["total"]
    return int(total or 0)


def _active_assignment(institution: Institution, *, for_update: bool = False):
    queryset = InstitutionPlanAssignment.objects.filter(
        institution_id=institution.id,
        status=AssignmentStatus.ACTIVE,
    ).select_related("plan")
    if for_update:
        queryset = queryset.select_for_update()
    return queryset.first()


def get_storage_allowance(institution: Institution, *, for_update: bool = False) -> dict:
    """Resolve the effective storage allowance for the institution."""
    assignment = _active_assignment(institution, for_update=for_update)
    if assignment is None:
        return {
            "plan": None,
            "limit_bytes": DEFAULT_STORAGE_LIMIT_BYTES,
            "unlimited": False,
            "source": "FREE",
        }
    plan = assignment.plan
    if plan.unlimited_storage:
        return {"plan": plan.code, "limit_bytes": None, "unlimited": True, "source": "PLAN"}
    limit = plan.storage_limit_bytes
    if limit is None:
        # A custom plan without a configured allowance gets the Free floor
        # rather than silently unlimited storage.
        limit = STORAGE_LIMIT_BY_PLAN.get(plan.code, DEFAULT_STORAGE_LIMIT_BYTES)
    return {"plan": plan.code, "limit_bytes": int(limit), "unlimited": False, "source": "PLAN"}


def storage_snapshot(institution: Institution) -> dict:
    """Return used/limit/remaining figures for the entitlement snapshot."""
    allowance = get_storage_allowance(institution)
    used = get_storage_usage(institution)
    limit = allowance["limit_bytes"]
    remaining = None if allowance["unlimited"] else max(limit - used, 0)
    return {
        "used_bytes": used,
        "limit_bytes": limit,
        "remaining_bytes": remaining,
        "unlimited": allowance["unlimited"],
        "plan": allowance["plan"],
        "source": allowance["source"],
    }


def check_storage_quota(institution: Institution, required_bytes: int) -> None:
    """Raise ``StorageQuotaExceeded`` before any bytes are written.

    Locks the active plan assignment for the duration of the caller's
    transaction so concurrent uploads for the same institution cannot both
    pass the check.
    """
    if institution is None or not getattr(institution, "id", None):
        return
    allowance = get_storage_allowance(institution, for_update=True)
    if allowance["unlimited"]:
        return
    used = get_storage_usage(institution)
    limit = allowance["limit_bytes"]
    if used + max(int(required_bytes), 0) > limit:
        raise StorageQuotaExceeded(
            limit_bytes=limit,
            used_bytes=used,
            required_bytes=int(required_bytes),
            plan=allowance["plan"],
        )
