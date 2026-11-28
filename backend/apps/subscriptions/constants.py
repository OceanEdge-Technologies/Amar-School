"""Constants for subscription plans and institution entitlements (OCE-50 / M5.14).

Derived from:
- DEC-09 / OCE-14 (approved plan rules)
- D05 Section 10 (business rules)
- D06 Section 11 (schema and seed values)
- D55-D66 (owner-approved OCE-50 decisions)
"""

from __future__ import annotations

from decimal import Decimal
from enum import StrEnum

from django.db import models
from django.utils.translation import gettext_lazy as _


class PlanCode(StrEnum):
    """Stable plan codes exposed by ``/auth/me/permissions/``."""

    BASIC = "BASIC"
    STANDARD = "STANDARD"
    PREMIUM = "PREMIUM"
    COACHING_CENTER = "COACHING_CENTER"


class EntitlementCode(StrEnum):
    """Release One plan entitlements (independent of role permissions)."""

    RESULT_SMS = "result_sms"
    MONTHLY_ATTENDANCE_REPORT = "monthly_attendance_report"
    IMMEDIATE_ABSENCE_SMS = "immediate_absence_sms"
    AI_TOOLS = "ai_tools"
    PUSH_NOTIFICATIONS = "push_notifications"
    EMAIL_NOTIFICATIONS = "email_notifications"


class PaymentStatus(models.TextChoices):
    """Lifecycle of a provider payment attempt."""

    PENDING = "PENDING", "Pending"
    PAID = "PAID", "Paid"
    FAILED = "FAILED", "Failed"
    CANCELLED = "CANCELLED", "Cancelled"


class AssignmentStatus(models.TextChoices):
    """Lifecycle states for an institution plan assignment (D64)."""

    ACTIVE = "ACTIVE", _("Active")
    SUPERSEDED = "SUPERSEDED", _("Superseded")


ENTITLEMENT_CATALOG: dict[str, dict[str, str]] = {
    EntitlementCode.RESULT_SMS: {
        "name": "Result SMS",
        "description": "Result publication SMS to every student's guardian.",
    },
    EntitlementCode.MONTHLY_ATTENDANCE_REPORT: {
        "name": "Monthly Attendance Report",
        "description": "Monthly attendance report delivered to guardians.",
    },
    EntitlementCode.IMMEDIATE_ABSENCE_SMS: {
        "name": "Immediate Absence SMS",
        "description": "Premium-only absence SMS, suppressed for teacher-approved leave.",
    },
    EntitlementCode.AI_TOOLS: {
        "name": "AI Tools",
        "description": "Premium-only AI-assisted tools.",
    },
    EntitlementCode.PUSH_NOTIFICATIONS: {
        "name": "Push Notifications",
        "description": "In-app and device push notifications.",
    },
    EntitlementCode.EMAIL_NOTIFICATIONS: {
        "name": "Email Notifications",
        "description": "Email notifications for institution members and guardians.",
    },
}

ALL_ENTITLEMENT_CODES: tuple[str, ...] = tuple(ENTITLEMENT_CATALOG)

# D66: product-mandated entitlements. They can never be disabled.
MANDATORY_ENTITLEMENTS: frozenset[str] = frozenset(
    {
        EntitlementCode.RESULT_SMS,
        EntitlementCode.MONTHLY_ATTENDANCE_REPORT,
        EntitlementCode.PUSH_NOTIFICATIONS,
        EntitlementCode.EMAIL_NOTIFICATIONS,
    }
)

# D66: entitlements that may only be enabled on the School Premium plan.
PREMIUM_ONLY_ENTITLEMENTS: frozenset[str] = frozenset(
    {
        EntitlementCode.IMMEDIATE_ABSENCE_SMS,
        EntitlementCode.AI_TOOLS,
    }
)

# D62: student statuses that count toward a plan's student limit.
COUNTED_STUDENT_STATUSES: tuple[str, ...] = ("ACTIVE", "INACTIVE", "SUSPENDED")

# D79: plan-based storage allowances. These are seed configuration values; the
# owner edits plan rows, not application code. No active plan falls back to the
# Free allowance of 100 MB.
STORAGE_MB = 1024 * 1024
DEFAULT_STORAGE_LIMIT_BYTES: int = 100 * STORAGE_MB
STORAGE_LIMIT_BY_PLAN: dict[str, int] = {
    PlanCode.BASIC: 1024 * STORAGE_MB,  # 1 GB
    PlanCode.STANDARD: 5 * 1024 * STORAGE_MB,  # 5 GB
    PlanCode.PREMIUM: 10 * 1024 * STORAGE_MB,  # 10 GB
    PlanCode.COACHING_CENTER: 1024 * STORAGE_MB,  # 1 GB
}

# D06 Section 11.4 / DEC-09 seed data. These are seed configuration values, not
# hard-coded application rules: the owner edits the rows, not the code.
PLAN_SEEDS: tuple[dict, ...] = (
    {
        "code": PlanCode.BASIC,
        "name": "School Basic",
        "institution_type": "SCHOOL",
        "price_amount": Decimal("2000.00"),
        "student_limit": 200,
        "unlimited_students": False,
        "entitlements": {
            EntitlementCode.RESULT_SMS: True,
            EntitlementCode.MONTHLY_ATTENDANCE_REPORT: True,
            EntitlementCode.IMMEDIATE_ABSENCE_SMS: False,
            EntitlementCode.AI_TOOLS: False,
            EntitlementCode.PUSH_NOTIFICATIONS: True,
            EntitlementCode.EMAIL_NOTIFICATIONS: True,
        },
    },
    {
        "code": PlanCode.STANDARD,
        "name": "School Standard",
        "institution_type": "SCHOOL",
        "price_amount": Decimal("5000.00"),
        "student_limit": 500,
        "unlimited_students": False,
        "entitlements": {
            EntitlementCode.RESULT_SMS: True,
            EntitlementCode.MONTHLY_ATTENDANCE_REPORT: True,
            EntitlementCode.IMMEDIATE_ABSENCE_SMS: False,
            EntitlementCode.AI_TOOLS: False,
            EntitlementCode.PUSH_NOTIFICATIONS: True,
            EntitlementCode.EMAIL_NOTIFICATIONS: True,
        },
    },
    {
        "code": PlanCode.PREMIUM,
        "name": "School Premium",
        "institution_type": "SCHOOL",
        "price_amount": Decimal("15000.00"),
        "student_limit": None,
        "unlimited_students": True,
        "entitlements": {
            EntitlementCode.RESULT_SMS: True,
            EntitlementCode.MONTHLY_ATTENDANCE_REPORT: True,
            EntitlementCode.IMMEDIATE_ABSENCE_SMS: True,
            EntitlementCode.AI_TOOLS: True,
            EntitlementCode.PUSH_NOTIFICATIONS: True,
            EntitlementCode.EMAIL_NOTIFICATIONS: True,
        },
    },
    {
        "code": PlanCode.COACHING_CENTER,
        "name": "Coaching Center",
        "institution_type": "COACHING_CENTER",
        "price_amount": Decimal("1200.00"),
        "student_limit": None,
        "unlimited_students": False,
        "entitlements": {
            EntitlementCode.RESULT_SMS: True,
            EntitlementCode.MONTHLY_ATTENDANCE_REPORT: True,
            EntitlementCode.IMMEDIATE_ABSENCE_SMS: False,
            EntitlementCode.AI_TOOLS: False,
            EntitlementCode.PUSH_NOTIFICATIONS: True,
            EntitlementCode.EMAIL_NOTIFICATIONS: True,
        },
    },
)


def legacy_plan_mapping(institution_type: str, legacy_plan: str) -> str:
    """Map a legacy ``settings["plan"]`` value to a seed plan code."""
    if institution_type == "COACHING_CENTER":
        return PlanCode.COACHING_CENTER
    candidate = (legacy_plan or "").strip().upper()
    if candidate in {PlanCode.BASIC, PlanCode.STANDARD, PlanCode.PREMIUM}:
        return candidate
    return PlanCode.BASIC
