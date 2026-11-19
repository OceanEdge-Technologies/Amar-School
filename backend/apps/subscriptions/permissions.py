"""Authorization helpers for the owner-only plan control area (D58/D66)."""

from __future__ import annotations

from rest_framework.permissions import BasePermission
from rest_framework.request import Request

from apps.users.permissions import PermissionKey, has_institution_permission


class IsPlatformOwner(BasePermission):
    """Allow only superusers/staff holding the isolated ``plan.manage`` capability.

    Evaluated before tenant resolution; institution roles never satisfy it.
    """

    message = "Owner-only plan control."

    def has_permission(self, request: Request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and has_institution_permission(request.user, PermissionKey.PLAN_MANAGE)
        )
