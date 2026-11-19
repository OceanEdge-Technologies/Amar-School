"""Constants for restricted student documents (OCE-48 / M5.12)."""

from __future__ import annotations

from django.db import models
from django.utils.translation import gettext_lazy as _


class DocumentType(models.TextChoices):
    """Verified Release One document categories."""

    BIRTH_CERTIFICATE = "BIRTH_CERTIFICATE", _("Birth Registration Certificate")
    TRANSFER_CERTIFICATE = "TRANSFER_CERTIFICATE", _("School Transfer Certificate")
    GUARDIAN_NID = "GUARDIAN_NID", _("Guardian National ID Copy")
    PREVIOUS_TRANSCRIPT = "PREVIOUS_TRANSCRIPT", _("Previous Class Transcript")
    OTHER = "OTHER", _("Other Official Record")
