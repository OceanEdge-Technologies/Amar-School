"""Constants for attendance management (OCE-40 / M5.4)."""

from __future__ import annotations

from django.db import models
from django.utils.translation import gettext_lazy as _


class AttendanceStatus(models.TextChoices):
    """Release One attendance states (D05 BR-AT series)."""

    PRESENT = "PRESENT", _("Present")
    ABSENT = "ABSENT", _("Absent")
    APPROVED_LEAVE = "APPROVED_LEAVE", _("Approved Leave")


class AttendanceEventType(models.TextChoices):
    RECORDED = "RECORDED", _("Recorded")
    CORRECTED = "CORRECTED", _("Corrected")
