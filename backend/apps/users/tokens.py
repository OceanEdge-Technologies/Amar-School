"""Cryptographic token management for Amar School (AUTH-006, SEC-004, D08).

Implements compact, tamper-proof HMAC-SHA256 tokens for short-lived access
credentials and refresh credentials with rotation and replay defense.
"""

import base64
import hashlib
import hmac
import json
import time
import uuid

from django.conf import settings
from django.utils.translation import gettext_lazy as _

from .exceptions import InvalidTokenError, TokenExpiredError


def _base64url_encode(data: bytes) -> str:
    """Encode bytes using URL-safe base64 without trailing padding."""
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _base64url_decode(data: str) -> bytes:
    """Decode a URL-safe base64 string, adding padding as necessary."""
    padding = 4 - (len(data) % 4)
    if padding and padding != 4:
        data += "=" * padding
    return base64.urlsafe_b64decode(data.encode("ascii"))


def hash_token(raw_token: str) -> str:
    """Generate a SHA-256 hash of a raw token for secure database storage (D08)."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_token(
    payload: dict,
    lifetime_seconds: int,
    secret_key: str | None = None,
) -> str:
    """Create a signed HMAC-SHA256 compact token.

    Format: base64url(header).base64url(payload).base64url(signature)
    """
    secret = (secret_key or settings.SECRET_KEY).encode("utf-8")
    now = int(time.time())

    full_payload = {
        **payload,
        "iat": now,
        "exp": now + lifetime_seconds,
    }

    header = {"alg": "HS256", "typ": "JWT"}
    header_bytes = json.dumps(header, separators=(",", ":")).encode("utf-8")
    payload_bytes = json.dumps(full_payload, separators=(",", ":")).encode("utf-8")

    header_b64 = _base64url_encode(header_bytes)
    payload_b64 = _base64url_encode(payload_bytes)

    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    signature = hmac.new(secret, signing_input, hashlib.sha256).digest()
    sig_b64 = _base64url_encode(signature)

    return f"{header_b64}.{payload_b64}.{sig_b64}"


def decode_token(
    token: str,
    expected_type: str | None = None,
    secret_key: str | None = None,
    verify_expiration: bool = True,
) -> dict:
    """Decode and verify a signed token.

    Checks:
    - 3-part compact structure (header.payload.signature)
    - HMAC-SHA256 signature in constant time
    - Expiration timestamp (exp)
    - Expected token type (access vs refresh)
    """
    if not token or not isinstance(token, str):
        raise InvalidTokenError(_("Token must be a non-empty string."))

    parts = token.strip().split(".")
    if len(parts) != 3:
        raise InvalidTokenError(_("Token format is invalid."))

    header_b64, payload_b64, sig_b64 = parts
    secret = (secret_key or settings.SECRET_KEY).encode("utf-8")

    # Verify signature in constant time
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(secret, signing_input, hashlib.sha256).digest()

    try:
        actual_sig = _base64url_decode(sig_b64)
    except Exception as exc:
        raise InvalidTokenError(_("Invalid token signature encoding.")) from exc

    if not hmac.compare_digest(expected_sig, actual_sig):
        raise InvalidTokenError(_("Token signature verification failed."))

    # Parse payload
    try:
        payload_bytes = _base64url_decode(payload_b64)
        payload = json.loads(payload_bytes.decode("utf-8"))
    except Exception as exc:
        raise InvalidTokenError(_("Token payload is not valid JSON.")) from exc

    # Check expiration
    if verify_expiration:
        exp = payload.get("exp")
        if not exp or not isinstance(exp, int | float):
            raise InvalidTokenError(_("Token is missing a valid expiration timestamp."))
        if time.time() >= exp:
            raise TokenExpiredError(_("Token has expired."))

    # Check token type
    if expected_type is not None:
        token_type = payload.get("type")
        if token_type != expected_type:
            raise InvalidTokenError(
                _("Token type '{actual}' does not match expected '{expected}'.").format(
                    actual=token_type, expected=expected_type
                )
            )

    return payload


def create_access_token(user, additional_claims: dict | None = None) -> str:
    """Generate a 24-hour access token by default (AUTH-006)."""
    lifetime = getattr(settings, "AUTH_ACCESS_TOKEN_LIFETIME", 86400)  # 24 hours
    payload = {
        "sub": str(user.id),
        "phone": getattr(user, "phone_number", ""),
        "type": "access",
        "jti": uuid.uuid4().hex,
    }
    if additional_claims:
        payload.update(additional_claims)

    return create_token(payload=payload, lifetime_seconds=lifetime)


def create_refresh_token(user, family_id: uuid.UUID | None = None) -> tuple[str, str, uuid.UUID]:
    """Generate a refresh token with rotation family tracking (SEC-004, D08).

    Returns:
        (raw_token, jti, family_id)
    """
    lifetime = getattr(settings, "AUTH_REFRESH_TOKEN_LIFETIME", 604800)  # 7 days
    token_jti = uuid.uuid4().hex
    resolved_family_id = family_id or uuid.uuid4()

    payload = {
        "sub": str(user.id),
        "type": "refresh",
        "jti": token_jti,
        "family_id": str(resolved_family_id),
    }

    raw_token = create_token(payload=payload, lifetime_seconds=lifetime)
    return raw_token, token_jti, resolved_family_id
