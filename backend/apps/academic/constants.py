"""Constants and status enums for Academic Structure (OCE-37).

Derived from:
- DEC-05 Academic Structure
- D06 Database Design Section 4
- D05 Business Rules Section 3
- PRD Addendum v1.1
"""

from django.db import models
from django.utils.translation import gettext_lazy as _


class AcademicYearStatus(models.TextChoices):
    """Lifecycle status of an institution's academic year."""

    PLANNED = "PLANNED", _("Planned")
    ACTIVE = "ACTIVE", _("Active")
    COMPLETED = "COMPLETED", _("Completed")
    ARCHIVED = "ARCHIVED", _("Archived")


class ClassType(models.TextChoices):
    """Classification of academic class or coaching batch structure."""

    CLASS_GRADE = "CLASS_GRADE", _("School Class / Grade")
    COACHING_BATCH = "COACHING_BATCH", _("Solo Coaching Center Batch")


class HolidayType(models.TextChoices):
    """Classification of institution-specific holidays and calendar events."""

    NATIONAL = "NATIONAL", _("National Holiday")
    RELIGIOUS = "RELIGIOUS", _("Religious Holiday")
    INSTITUTIONAL = "INSTITUTIONAL", _("Institution Observance")
    VACATION = "VACATION", _("Academic Vacation / Term Break")
    EMERGENCY = "EMERGENCY", _("Emergency / Weather Closure")


class EnrollmentStatus(models.TextChoices):
    """Lifecycle status of a student's enrollment record."""

    ACTIVE = "ACTIVE", _("Active")
    COMPLETED = "COMPLETED", _("Completed")
    PROMOTED = "PROMOTED", _("Promoted to Next Grade")
    TRANSFERRED = "TRANSFERRED", _("Transferred")
    REPEATED = "REPEATED", _("Repeating Year")
    WITHDRAWN = "WITHDRAWN", _("Withdrawn")
