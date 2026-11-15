"""Custom exceptions for user identity, authentication, and session lifecycle."""


class UserAuthError(Exception):
    """Base exception for user authentication and authorization."""


class AuthenticationFailedError(UserAuthError):
    """Raised when authentication credentials (phone/PIN) are invalid."""


class AccountLockedError(UserAuthError):
    """Raised when an account is temporarily locked out due to repeated failures (SEC-006)."""


class AccountPendingError(UserAuthError):
    """Raised when attempting login on an account pending approval."""


class AccountInactiveError(UserAuthError):
    """Raised when attempting login on a suspended or inactive account."""


class TokenError(UserAuthError):
    """Base exception for token lifecycle errors."""


class TokenReplayError(TokenError):
    """Raised when an already rotated or revoked refresh token is replayed."""


class TokenExpiredError(TokenError):
    """Raised when an access or refresh token has expired."""


class InvalidTokenError(TokenError):
    """Raised when a token signature or payload is invalid."""
