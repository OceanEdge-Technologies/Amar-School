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
