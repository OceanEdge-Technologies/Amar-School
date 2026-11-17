"""Constants and choices for the Student domain (OCE-38 / M5.2).

Derived from:
- D06 Database Design Section 4.5 (student_profiles)
- D05 Business Rules Section 4 (Student lifecycle and validation)
- PRD Addendum v1.1
"""

from django.db import models
from django.utils.translation import gettext_lazy as _


class StudentStatus(models.TextChoices):
    """Lifecycle statuses for a student profile."""

    ACTIVE = "ACTIVE", _("Active")
    INACTIVE = "INACTIVE", _("Inactive")
    SUSPENDED = "SUSPENDED", _("Suspended")
    GRADUATED = "GRADUATED", _("Graduated")
    WITHDRAWN = "WITHDRAWN", _("Withdrawn")
    ARCHIVED = "ARCHIVED", _("Archived")


class Gender(models.TextChoices):
    """Gender options for student demographics."""

    MALE = "MALE", _("Male")
    FEMALE = "FEMALE", _("Female")
    OTHER = "OTHER", _("Other")
    UNSPECIFIED = "UNSPECIFIED", _("Unspecified")


class BloodGroup(models.TextChoices):
    """Blood group classifications."""

    A_POSITIVE = "A+", _("A Positive (A+)")
    A_NEGATIVE = "A-", _("A Negative (A-)")
    B_POSITIVE = "B+", _("B Positive (B+)")
    B_NEGATIVE = "B-", _("B Negative (B-)")
    AB_POSITIVE = "AB+", _("AB Positive (AB+)")
    AB_NEGATIVE = "AB-", _("AB Negative (AB-)")
    O_POSITIVE = "O+", _("O Positive (O+)")
    O_NEGATIVE = "O-", _("O Negative (O-)")
    UNKNOWN = "UNKNOWN", _("Unknown")
