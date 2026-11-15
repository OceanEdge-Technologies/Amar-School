"""SMS encoding and multipart calculation utilities for Bangladesh telecom aggregators (M4.3, OCE-73).

Telecom Invariants:
- GSM 7-bit: 160 characters for single-part SMS; 153 characters per part for multi-part concatenated SMS.
- UCS-2 (Unicode / Bangla): 70 characters for single-part SMS; 67 characters per part for multi-part concatenated SMS.
- Any character outside GSM 7-bit alphabet (including Bengali script) triggers UCS-2 encoding.
"""

from __future__ import annotations

import unicodedata

# GSM 03.38 standard character set
GSM_BASIC_CHARS = set(
    "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\x1bÆæßÉ"
    " !\"#¤%&'()*+,-./0123456789:;<=>?"
    "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿"
    "abcdefghijklmnopqrstuvwxyzäöñüà"
)

# GSM 03.38 extended character set (counted as 2 characters in GSM-7)
GSM_EXTENDED_CHARS = set("^{}\\[~]|€")


def is_gsm7_text(text: str) -> bool:
    """Determine whether a string can be encoded using standard GSM 7-bit alphabet."""
    all_gsm = GSM_BASIC_CHARS | GSM_EXTENDED_CHARS
    return all(ch in all_gsm for ch in text)


def calculate_sms_parts(message_text: str) -> tuple[int, str, int]:
    """Calculate the number of SMS parts, encoding standard, and billable character length.

    Args:
        message_text: Raw message content.

    Returns:
        tuple of (parts_count, encoding, effective_length):
            - parts_count (int): Total SMS parts (minimum 1).
            - encoding (str): 'GSM-7' or 'UCS-2'.
            - effective_length (int): Effective character count considering escape characters.
    """
    if not message_text:
        return 1, "GSM-7", 0

    # Normalize unicode to compose any separated diacritics
    normalized = unicodedata.normalize("NFC", message_text)

    if is_gsm7_text(normalized):
        encoding = "GSM-7"
        # In GSM-7, extended characters count as 2 characters
        effective_len = sum(2 if ch in GSM_EXTENDED_CHARS else 1 for ch in normalized)
        if effective_len <= 160:
            parts = 1
        else:
            parts = (effective_len + 152) // 153
    else:
        encoding = "UCS-2"
        # In UCS-2 (Bangla / Arabic / emojis), length is character count
        effective_len = len(normalized)
        if effective_len <= 70:
            parts = 1
        else:
            parts = (effective_len + 66) // 67

    return max(1, parts), encoding, effective_len
