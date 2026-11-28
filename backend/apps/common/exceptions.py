"""Shared domain exceptions mapped to consistent HTTP responses (OCE-39, D54)."""

from __future__ import annotations

from rest_framework import status
from rest_framework.exceptions import APIException


class ConflictError(APIException):
    """Raised when a unique domain resource already exists (HTTP 409)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "The resource conflicts with an existing record."
    default_code = "conflict"

    def __init__(self, detail: dict | str | None = None):
        super().__init__(detail or self.default_detail)


class ResourceInUse(APIException):
    """Raised when a change would orphan dependent records (HTTP 409).

    ``affected_entries`` lists the dependent timetable rows so the UI can show
    exactly what must be resolved first; nothing is deleted implicitly.
    """

    status_code = status.HTTP_409_CONFLICT
    default_detail = "The resource is still in use."
    default_code = "resource_in_use"

    def __init__(
        self,
        message: str,
        *,
        code: str = "RESOURCE_IN_USE",
        affected_entries: list[dict] | None = None,
    ) -> None:
        self.detail = {
            "error": {
                "code": code,
                "message": message,
                "details": {"affected_entries": affected_entries or []},
            }
        }
