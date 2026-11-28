"""Domain exceptions for subscriptions, mapped to the OCE-50 error contract."""

from __future__ import annotations

from rest_framework import status
from rest_framework.exceptions import APIException


def error_envelope(code: str, message: str, details: dict | None = None) -> dict:
    return {"error": {"code": code, "message": message, "details": details or {}}}


class StudentLimitReached(APIException):
    """Institution reached its configured hard student cap (D56/D57)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "The institution has reached its student limit."
    default_code = "student_limit_reached"

    def __init__(self, *, limit: int, current_count: int, plan: str):
        payload = error_envelope(
            "STUDENT_LIMIT_REACHED",
            "The institution has reached its student limit.",
            {"limit": limit, "current_count": current_count, "plan": plan},
        )
        super().__init__(payload)
        self.detail = payload


class MandatoryEntitlementError(APIException):
    """Attempt to disable a product-mandated entitlement (D66)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "Mandatory entitlements cannot be disabled."
    default_code = "mandatory_entitlement"

    def __init__(self, codes: list[str]):
        payload = error_envelope(
            "MANDATORY_ENTITLEMENT",
            "Mandatory entitlements cannot be disabled.",
            {"entitlements": codes},
        )
        super().__init__(payload)
        self.detail = payload


class PlanConstraintViolation(APIException):
    """Plan configuration violates an approved product constraint (D66)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "The plan configuration violates an approved product constraint."
    default_code = "plan_constraint_violation"

    def __init__(self, message: str, details: dict | None = None):
        payload = error_envelope("PLAN_CONSTRAINT_VIOLATION", message, details)
        super().__init__(payload)
        self.detail = payload


class UnknownEntitlementError(APIException):
    """Unknown entitlement code supplied by the owner (D66)."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Unknown entitlement code."
    default_code = "unknown_entitlement"

    def __init__(self, codes: list[str]):
        payload = error_envelope(
            "UNKNOWN_ENTITLEMENT",
            "Unknown entitlement code.",
            {"entitlements": codes},
        )
        super().__init__(payload)
        self.detail = payload


class ActiveAssignmentConflict(APIException):
    """Concurrent assignment race detected (D64)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "A concurrent plan assignment conflict occurred."
    default_code = "active_assignment_conflict"

    def __init__(self):
        payload = error_envelope(
            "ACTIVE_ASSIGNMENT_CONFLICT",
            "A concurrent plan assignment conflict occurred; retry the request.",
        )
        super().__init__(payload)
        self.detail = payload


class EntitlementRequired(APIException):
    """AI (or other entitlement-gated) operation without the required plan entitlement (D60)."""

    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "The institution plan does not include this entitlement."
    default_code = "ENTITLEMENT_REQUIRED"

    def __init__(self, entitlement: str):
        payload = error_envelope(
            "ENTITLEMENT_REQUIRED",
            "The institution plan does not include the required entitlement.",
            {"required_entitlement": entitlement},
        )
        super().__init__(payload)
        self.detail = payload


class StorageQuotaExceeded(APIException):
    """Institution would exceed its plan's private storage allowance (D79)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "The institution has reached its storage limit."
    default_code = "storage_quota_exceeded"

    def __init__(
        self,
        *,
        limit_bytes: int,
        used_bytes: int,
        required_bytes: int,
        plan: str | None,
    ):
        remaining = max(limit_bytes - used_bytes, 0)
        payload = error_envelope(
            "STORAGE_QUOTA_EXCEEDED",
            "The institution has reached its storage limit.",
            {
                "limit_bytes": limit_bytes,
                "used_bytes": used_bytes,
                "required_bytes": required_bytes,
                "remaining_bytes": remaining,
                "plan": plan,
            },
        )
        super().__init__(payload)
        self.detail = payload
