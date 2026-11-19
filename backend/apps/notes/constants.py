"""Constants for class notes (OCE-47 / M5.11)."""

from __future__ import annotations

from django.db import models
from django.utils.translation import gettext_lazy as _


class NoteContentType(models.TextChoices):
    """Supported note content (D05 BR-NT-002, D06 Section 8.2)."""

    TEXT = "TEXT", _("Text")
    PDF = "PDF", _("PDF")
    IMAGE = "IMAGE", _("Image")


class NoteVisibility(models.TextChoices):
    """Visibility lifecycle for a note."""

    PUBLISHED = "PUBLISHED", _("Published")
    ARCHIVED = "ARCHIVED", _("Archived")


FILE_CONTENT_TYPES = (NoteContentType.PDF, NoteContentType.IMAGE)
