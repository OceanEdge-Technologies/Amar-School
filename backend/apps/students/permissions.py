"""Authorization permissions for Student Profiles (OCE-38 / M5.2).

Derived from:
- D04 Roles and Permissions Matrix Section 5.1 & 6.5
- AUTHZ-001 (Deny by default)
- AUTHZ-002 (Strict tenant isolation)
- PERM-T001 (Student self-only view)
"""

from __future__ import annotations

from typing import Any

from rest_framework.permissions import BasePermission
from rest_framework.request import Request

from apps.users.models import UserRole
from apps.users.permissions import get_active_membership


class StudentPermission(BasePermission):
    """DRF Permission class enforcing D04 authorization rules for student profiles.

    Rules:
    - Administrative Leadership (HEAD_TEACHER, COACHING_DIRECTOR) and AUTHORIZED_STAFF:
      Permitted all management operations (List, Create, Retrieve, Update, Archive).
    - Faculty (TEACHER):
      Permitted read-only access (List, Retrieve). Denied write/mutate operations.
    - Students (STUDENT):
      Permitted self-only retrieval. Denied list access to other students, denied mutations.
    - Unauthenticated or non-tenant users: Denied.
    """

    def has_permission(self, request: Request, view: Any) -> bool:
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return False

        tenant = getattr(request, "tenant", None)
        if not tenant:
            return False

        membership = get_active_membership(user, tenant)
        if not membership:
            return False

        role = membership.role

        # Write operations (POST, PUT, PATCH, DELETE)
        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            return role in (
                UserRole.HEAD_TEACHER,
                UserRole.COACHING_DIRECTOR,
                UserRole.AUTHORIZED_STAFF,
            )

        # Read operations (GET, HEAD, OPTIONS)
        # All active institution members (Leadership, Staff, Teachers, Students) can access read endpoints,
        # but Students will be restricted at the object/queryset level to self-only.
        return True

    def has_object_permission(self, request: Request, view: Any, obj: Any) -> bool:
        user = getattr(request, "user", None)
        tenant = getattr(request, "tenant", None)
        membership = get_active_membership(user, tenant)
        if not membership:
            return False

        role = membership.role

        # Verify tenant boundary
        if getattr(obj, "institution_id", None) != tenant.id:
            return False

        # Administrative leadership & staff have full access
        if role in (
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
            UserRole.AUTHORIZED_STAFF,
        ):
            return True

        # Teachers have read-only access
        if role == UserRole.TEACHER:
            return request.method in ("GET", "HEAD", "OPTIONS")

        # Students have self-only read access (PERM-T001)
        if role == UserRole.STUDENT:
            if request.method not in ("GET", "HEAD", "OPTIONS"):
                return False
            return obj.user_id == user.id

        return False
