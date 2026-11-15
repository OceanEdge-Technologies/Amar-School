"""Unit tests for cryptographic token management (AUTH-006, SEC-004, D08)."""

import time
import uuid

import pytest
from django.contrib.auth import get_user_model

from apps.users.tokens import (
    InvalidTokenError,
    TokenExpiredError,
    create_access_token,
    create_refresh_token,
    create_token,
    decode_token,
    hash_token,
)

User = get_user_model()


@pytest.fixture
def active_user(db):
    return User.objects.create_user(
        phone_number="+8801711000001",
        pin="1357",
        name="Test User",
    )


@pytest.mark.django_db
class TestTokenPrimitives:
    """Test HMAC-SHA256 compact token creation, validation, and tampering protection."""

    def test_create_and_decode_access_token(self, active_user):
        token = create_access_token(active_user)
        assert isinstance(token, str)
        assert len(token.split(".")) == 3

        payload = decode_token(token, expected_type="access")
        assert payload["sub"] == str(active_user.id)
        assert payload["phone"] == active_user.phone_number
        assert payload["type"] == "access"
        assert "jti" in payload
        assert "exp" in payload
        assert payload["exp"] > time.time()

    def test_create_and_decode_refresh_token(self, active_user):
        family_id = uuid.uuid4()
        token, jti, resolved_family = create_refresh_token(active_user, family_id=family_id)

        assert isinstance(token, str)
        assert resolved_family == family_id

        payload = decode_token(token, expected_type="refresh")
        assert payload["sub"] == str(active_user.id)
        assert payload["type"] == "refresh"
        assert payload["jti"] == jti
        assert payload["family_id"] == str(family_id)

    def test_token_expiration_fails(self):
        # Create a token that expired 10 seconds ago
        payload = {"sub": "123", "type": "access"}
        token = create_token(payload, lifetime_seconds=-10)

        with pytest.raises(TokenExpiredError, match="Token has expired"):
            decode_token(token, expected_type="access")

    def test_tampered_signature_fails(self, active_user):
        token = create_access_token(active_user)
        header_b64, payload_b64, sig_b64 = token.split(".")

        # Modify signature
        tampered_sig = sig_b64[:-2] + ("aa" if sig_b64[-2:] != "aa" else "bb")
        tampered_token = f"{header_b64}.{payload_b64}.{tampered_sig}"

        with pytest.raises(InvalidTokenError, match="signature verification failed"):
            decode_token(tampered_token)

    def test_tampered_payload_fails(self, active_user):
        token = create_access_token(active_user)
        header_b64, payload_b64, sig_b64 = token.split(".")

        # Tamper payload
        tampered_token = f"{header_b64}.eyJhZG1pbiI6dHJ1ZX0.{sig_b64}"

        with pytest.raises(InvalidTokenError, match="signature verification failed"):
            decode_token(tampered_token)

    def test_invalid_token_format(self):
        with pytest.raises(InvalidTokenError, match="format is invalid"):
            decode_token("not-a-token")

        with pytest.raises(InvalidTokenError, match="format is invalid"):
            decode_token("part1.part2")

        with pytest.raises(InvalidTokenError, match="non-empty string"):
            decode_token("")

    def test_token_type_mismatch_fails(self, active_user):
        access_token = create_access_token(active_user)
        with pytest.raises(InvalidTokenError, match="does not match expected 'refresh'"):
            decode_token(access_token, expected_type="refresh")

    def test_hash_token_is_deterministic_sha256(self):
        token = "test.token.string"
        h1 = hash_token(token)
        h2 = hash_token(token)
        assert h1 == h2
        assert len(h1) == 64  # Hex SHA-256
