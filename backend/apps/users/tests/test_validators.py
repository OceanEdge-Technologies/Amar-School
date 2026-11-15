"""Tests for Bangladeshi phone normalization and PIN strength validation."""

import pytest
from django.core.exceptions import ValidationError

from apps.users.validators import normalize_phone_number, validate_pin_strength


class TestPhoneNormalization:
    @pytest.mark.parametrize(
        "raw_input, expected",
        [
            ("01711000000", "+8801711000000"),
            ("+8801711000000", "+8801711000000"),
            ("8801811000000", "+8801811000000"),
            ("01911-223344", "+8801911223344"),
            ("+88 01311 (223344)", "+8801311223344"),
            ("01411223344", "+8801411223344"),
            ("01511223344", "+8801511223344"),
            ("01611223344", "+8801611223344"),
        ],
    )
    def test_valid_phone_normalization(self, raw_input, expected):
        assert normalize_phone_number(raw_input) == expected

    @pytest.mark.parametrize(
        "invalid_input",
        [
            "",
            None,
            "01011223344",  # Invalid operator 010
            "01111223344",  # Invalid operator 011
            "01211223344",  # Invalid operator 012
            "0171100000",  # 10 digits (too short)
            "017110000000",  # 12 digits (too long)
            "+14155552671",  # US number
            "abcdefghijk",  # Non-numeric
            "01711-PHONE",
        ],
    )
    def test_invalid_phone_raises_validation_error(self, invalid_input):
        with pytest.raises(ValidationError):
            normalize_phone_number(invalid_input)


class TestPinStrengthValidation:
    @pytest.mark.parametrize("valid_pin", ["2849", "9182", "58291", "918273"])
    def test_valid_pin_passes(self, valid_pin):
        validate_pin_strength(valid_pin)

    @pytest.mark.parametrize(
        "invalid_pin",
        [
            "",
            None,
            "123",  # Too short (< 4 digits)
            "1234567",  # Too long (> 6 digits)
            "abcd",  # Non-numeric
            "123a",  # Alphanumeric
            "0000",  # Repeated digits
            "1111",  # Repeated digits
            "999999",  # Repeated digits
            "1234",  # Sequential ascending
            "2345",  # Sequential ascending
            "123456",  # Sequential ascending
            "4321",  # Sequential descending
            "654321",  # Sequential descending
        ],
    )
    def test_invalid_pin_raises_validation_error(self, invalid_pin):
        with pytest.raises(ValidationError):
            validate_pin_strength(invalid_pin)
