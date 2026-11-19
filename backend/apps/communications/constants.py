"""Constants for guardian communications (OCE-55)."""

from django.db import models
from django.utils.translation import gettext_lazy as _


class AbsenceSMSMode(models.TextChoices):
    """Owner-approved absence scheduling modes (both remain available)."""

    FIXED_20 = "FIXED_20", _("Fixed 20:00 Asia/Dhaka")
    LAST_PERIOD_PLUS_15 = "LAST_PERIOD_PLUS_15", _("15 minutes after the last scheduled period")


class CommunicationEventType(models.TextChoices):
    ABSENCE = "ABSENCE", _("Immediate absence")
    MONTHLY_ATTENDANCE = "MONTHLY_ATTENDANCE", _("Monthly attendance report")
    RESULT = "RESULT", _("Result publication")


class DispatchStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending")
    PROCESSING = "PROCESSING", _("Processing")
    COMPLETED = "COMPLETED", _("Completed")
    FAILED = "FAILED", _("Failed")
