"""Phone normalization and PIN strength validators."""

import re

from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _

# Valid Bangladeshi mobile prefix pattern: +8801[3-9] followed by 8 digits
BD_PHONE_REGEX = re.compile(r"^\+8801[3-9]\d{8}$")


def normalize_phone_number(raw_phone: str) -> str:
    """Normalize and validate a Bangladeshi mobile phone number into E.164 format (+8801XXXXXXXXX).

    Accepts inputs such as:
    - 01711000000
    - +8801711000000
    - 8801711000000
    - 01711-000000
    - +88 01711 000 000
    """
    if not raw_phone or not isinstance(raw_phone, str):
        raise ValidationError(_("Phone number must be a non-empty string."))

    # Strip whitespace, hyphens, dots, parentheses
    cleaned = re.sub(r"[\s\-\.\(\)]", "", raw_phone.strip())

    if cleaned.startswith("+880"):
        normalized = cleaned
    elif cleaned.startswith("880"):
        normalized = f"+{cleaned}"
    elif cleaned.startswith("01"):
        normalized = f"+88{cleaned}"
    else:
        raise ValidationError(
            _(
                "Invalid phone number format. Must be a Bangladeshi mobile number starting with 01 or +8801."
            )
        )

    if not BD_PHONE_REGEX.match(normalized):
        raise ValidationError(
            _(
                "Invalid Bangladeshi mobile number. Operator prefix must be 013-019 followed by 8 digits."
            )
        )

    return normalized


def validate_pin_strength(pin: str) -> None:
    """Validate PIN length, numeric composition, and reject trivial/sequential patterns.

    Accepts 4 to 6 numeric digits.
    Never logs or persists the plaintext PIN.
    """
    if not pin or not isinstance(pin, str):
        raise ValidationError(_("PIN must be a non-empty string."))

    if not pin.isdigit():
        raise ValidationError(_("PIN must contain only numeric digits (0-9)."))

    if not (4 <= len(pin) <= 6):
        raise ValidationError(_("PIN must be between 4 and 6 digits long."))

    # Reject repetitive digits (e.g. '0000', '1111', '999999')
    if len(set(pin)) == 1:
        raise ValidationError(_("PIN cannot consist of repeating identical digits."))

    # Reject sequentially ascending or descending digits (e.g. '1234', '4321', '123456')
    ascending = "0123456789"
    descending = "9876543210"
    if pin in ascending or pin in descending:
        raise ValidationError(_("PIN cannot be sequentially consecutive numbers."))
