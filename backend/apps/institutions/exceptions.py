"""Exceptions for multi-tenancy scoping and isolation enforcement."""


class TenantIsolationError(Exception):
    """Base exception for all multi-tenancy isolation and scoping violations."""


class TenantRequiredError(TenantIsolationError):
    """Raised when an operation requires an active tenant context but none was found."""


class CrossTenantAccessError(TenantIsolationError):
    """Raised when an operation attempts to access or modify records of another tenant."""


class CrossTenantWriteError(CrossTenantAccessError):
    """Raised when attempting to create or update a record with mismatched institution_id."""


class TenantNotFoundError(TenantIsolationError):
    """Raised when a requested tenant ID does not exist in the database."""


class TenantAccessDeniedError(TenantIsolationError):
    """Raised when a user/request attempts to access an institution they do not belong to."""
