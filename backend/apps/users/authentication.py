"""DRF Authentication backend for Amar School (AUTH-006, D08).

Supports Bearer tokens via HTTP Authorization header and secure HttpOnly cookies.
"""

from django.conf import settings
from django.utils.translation import gettext_lazy as _
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import User, UserStatus
from .tokens import InvalidTokenError, TokenExpiredError, decode_token


class TokenAuthentication(BaseAuthentication):
    """DRF Authentication class for short-lived HMAC-SHA256 access tokens."""

    def authenticate_header(self, request):
        return 'Bearer realm="api"'

    def authenticate(self, request):
        raw_token = self._extract_token(request)
        if not raw_token:
            return None

        try:
            payload = decode_token(raw_token, expected_type="access")
        except TokenExpiredError as exc:
            raise AuthenticationFailed(
                {"code": "TOKEN_EXPIRED", "message": _("Access token has expired.")}
            ) from exc
        except InvalidTokenError as exc:
            raise AuthenticationFailed(
                {"code": "TOKEN_INVALID", "message": _("Invalid access token.")}
            ) from exc

        user_id = payload.get("sub")
        try:
            user = User.objects.get(id=int(user_id))
        except (User.DoesNotExist, TypeError, ValueError) as exc:
            raise AuthenticationFailed(
                {"code": "USER_NOT_FOUND", "message": _("User not found.")}
            ) from exc

        if not user.is_active or user.status != UserStatus.ACTIVE:
            raise AuthenticationFailed(
                {
                    "code": "USER_INACTIVE",
                    "message": _("User account is inactive or suspended."),
                }
            )

        return user, payload

    def _extract_token(self, request) -> str | None:
        auth_header = request.headers.get("Authorization", "").strip()
        if auth_header:
            parts = auth_header.split()
            if len(parts) == 2 and parts[0].lower() == "bearer":
                return parts[1]

        cookie_name = getattr(settings, "AUTH_COOKIE_NAME_ACCESS", "access_token")
        if hasattr(request, "COOKIES") and cookie_name in request.COOKIES:
            return request.COOKIES[cookie_name]

        return None
