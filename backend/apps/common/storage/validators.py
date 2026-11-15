"""File upload validation and safe key generation (M4.2, OCE-72).

Enforces:
- File size limits per category (5 MB for restricted student documents, 10 MB for notes & general).
- Extension allowlist and executable/script denylist.
- Binary magic-byte / file-header inspection to prevent disguised malicious files.
- Safe, collision-free, tenant-scoped storage key generation with path traversal prevention.
- Cryptographic SHA-256 calculation for data integrity.
"""

from __future__ import annotations

import hashlib
import mimetypes
import os
import re
import uuid
from datetime import datetime
from typing import BinaryIO

from django.core.exceptions import ValidationError
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from .models import FileCategory

# Category size limits in bytes (PRD NFR-003, D06 Section 8.1)
MAX_SIZE_RESTRICTED_DOCUMENT = 5 * 1024 * 1024  # 5 MB
MAX_SIZE_GENERAL = 10 * 1024 * 1024  # 10 MB
MAX_SIZE_CLASS_NOTE = 10 * 1024 * 1024  # 10 MB

CATEGORY_SIZE_LIMITS: dict[str, int] = {
    FileCategory.RESTRICTED_DOCUMENT: MAX_SIZE_RESTRICTED_DOCUMENT,
    FileCategory.CLASS_NOTE: MAX_SIZE_CLASS_NOTE,
    FileCategory.GENERAL: MAX_SIZE_GENERAL,
}

# Strictly prohibited extensions (executables, scripts, and potentially hazardous formats)
PROHIBITED_EXTENSIONS = {
    ".exe",
    ".bat",
    ".cmd",
    ".sh",
    ".bash",
    ".py",
    ".js",
    ".mjs",
    ".php",
    ".html",
    ".htm",
    ".svg",
    ".xml",
    ".jar",
    ".msi",
    ".dll",
    ".com",
    ".scr",
    ".vbs",
    ".vbe",
    ".apk",
    ".bin",
    ".app",
    ".cgi",
    ".pl",
    ".rb",
    ".ps1",
}

# Permitted extensions by category
ALLOWED_EXTENSIONS = {
    # Documents
    ".pdf",
    ".doc",
    ".docx",
    # Images
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    # Data / Text
    ".xlsx",
    ".csv",
    ".txt",
}

# Expected MIME types mapped by file extension
MIME_BY_EXTENSION: dict[str, str] = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv",
    ".txt": "text/plain",
}

# Binary magic signatures
MAGIC_SIGNATURES: dict[str, list[bytes]] = {
    ".pdf": [b"%PDF-"],
    ".jpg": [b"\xff\xd8\xff"],
    ".jpeg": [b"\xff\xd8\xff"],
    ".png": [b"\x89PNG\r\n\x1a\n"],
    ".doc": [b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"],  # OLE Compound Document
    ".docx": [b"PK\x03\x04"],  # ZIP container
    ".xlsx": [b"PK\x03\x04"],  # ZIP container
}

# Dangerous binary signatures that should never appear in plain text/csv
DANGEROUS_MAGIC_HEADERS: list[bytes] = [
    b"MZ",  # DOS / Windows executable
    b"\x7fELF",  # Linux executable
    b"%!",  # PostScript
    b"#!/",  # Shell script shebang
]


def sanitize_filename(filename: str) -> str:
    """Sanitize uploaded filename, stripping paths, null bytes, and unsafe characters."""
    if not filename:
        return "unnamed_file"

    # Strip directory components (prevents path traversal)
    clean_name = os.path.basename(filename)
    clean_name = clean_name.replace("\\", "/").split("/")[-1]

    # Remove null bytes and control characters
    clean_name = "".join(
        ch for ch in clean_name if ch.isprintable() and ch not in ("\x00", "\r", "\n")
    )

    # Replace unsafe characters, keeping alphanumeric, dots, dashes, underscores
    clean_name = re.sub(r"[^\w\.\-\_]", "_", clean_name)

    # Collapse repeated dots and underscores
    clean_name = re.sub(r"\.{2,}", ".", clean_name)
    clean_name = re.sub(r"_{2,}", "_", clean_name)
    clean_name = re.sub(r"_+\.", ".", clean_name)

    # Strip leading/trailing dots and spaces
    clean_name = clean_name.strip(". ")

    if not clean_name:
        return "unnamed_file"

    return clean_name[:200]


def verify_magic_bytes(header: bytes, ext: str) -> bool:
    """Validate binary header against expected magic signatures for extension."""
    ext_lower = ext.lower()

    # WebP check (RIFF header + WEBP identifier)
    if ext_lower == ".webp":
        return len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP"

    # Known binary magic signatures
    if ext_lower in MAGIC_SIGNATURES:
        signatures = MAGIC_SIGNATURES[ext_lower]
        return any(header.startswith(sig) for sig in signatures)

    # Plain text / CSV files
    if ext_lower in (".txt", ".csv"):
        # Must not start with executable signatures
        if any(header.startswith(sig) for sig in DANGEROUS_MAGIC_HEADERS):
            return False
        # Must not contain null bytes in first 512 bytes
        if b"\x00" in header:
            return False
        return True

    return False


def validate_file_upload(
    file_obj: BinaryIO,
    category: str,
    original_filename: str | None = None,
) -> tuple[str, str, int, str]:
    """Validate an uploaded file against size, extension, and magic-byte policies.

    Args:
        file_obj: Uploaded file stream (Django UploadedFile or file-like object).
        category: Target FileCategory ('restricted_document', 'class_note', 'general').
        original_filename: Optional explicit filename. If omitted, extracted from file_obj.

    Returns:
        tuple containing:
            - sanitized_filename (str)
            - detected_mime_type (str)
            - file_size (int)
            - sha256_checksum (str)

    Raises:
        ValidationError: If file violates size, extension, or content integrity checks.
    """
    raw_name = original_filename or getattr(file_obj, "name", "") or "upload"
    sanitized_name = sanitize_filename(raw_name)

    # 1. Extension validation
    root_name, ext = os.path.splitext(sanitized_name)
    ext_lower = ext.lower()

    if not ext_lower:
        raise ValidationError(_("File must have a valid extension."))

    if ext_lower in PROHIBITED_EXTENSIONS:
        raise ValidationError(
            _(f"Files with extension '{ext_lower}' are strictly prohibited for security reasons.")
        )

    if ext_lower not in ALLOWED_EXTENSIONS:
        raise ValidationError(
            _(
                f"Unsupported file extension '{ext_lower}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
            )
        )

    # 2. File size validation
    max_size = CATEGORY_SIZE_LIMITS.get(category, MAX_SIZE_GENERAL)

    # Read and inspect content
    file_obj.seek(0)
    header = file_obj.read(512)

    # Compute full size and sha256 checksum
    hasher = hashlib.sha256()
    hasher.update(header)
    computed_size = len(header)

    while chunk := file_obj.read(65536):
        hasher.update(chunk)
        computed_size += len(chunk)
        if computed_size > max_size:
            max_mb = max_size // (1024 * 1024)
            raise ValidationError(
                _(f"File exceeds maximum allowed size of {max_mb} MB for category '{category}'.")
            )

    # Reset file cursor for downstream storage adapters
    file_obj.seek(0)

    if computed_size == 0:
        raise ValidationError(_("Cannot upload an empty file."))

    if computed_size > max_size:
        max_mb = max_size // (1024 * 1024)
        raise ValidationError(
            _(f"File exceeds maximum allowed size of {max_mb} MB for category '{category}'.")
        )

    # 3. Magic bytes / content integrity validation
    if not verify_magic_bytes(header, ext_lower):
        raise ValidationError(
            _(
                "File content does not match the specified extension or contains unauthorized binary format."
            )
        )

    detected_mime = (
        MIME_BY_EXTENSION.get(ext_lower)
        or mimetypes.guess_type(sanitized_name)[0]
        or "application/octet-stream"
    )
    sha256_checksum = hasher.hexdigest()

    return sanitized_name, detected_mime, computed_size, sha256_checksum


def generate_safe_storage_key(
    institution_id: int | str,
    category: str,
    filename: str,
    dt: datetime | None = None,
) -> str:
    """Generate safe, collision-free, opaque object key.

    Path format:
        institutions/<institution_id>/<category>/<YYYY>/<MM>/<uuid>_<sanitized_filename>

    Guarantees:
        - Scoped strictly by tenant institution ID.
        - Directory traversal strings (../) stripped.
        - Collision-free via UUID prefix.
    """
    clean_cat = sanitize_filename(category).lower()
    clean_inst = str(institution_id).strip()
    clean_name = sanitize_filename(filename)

    timestamp = dt or timezone.now()
    year = timestamp.strftime("%Y")
    month = timestamp.strftime("%m")
    unique_prefix = uuid.uuid4().hex[:12]

    return f"institutions/{clean_inst}/{clean_cat}/{year}/{month}/{unique_prefix}_{clean_name}"
