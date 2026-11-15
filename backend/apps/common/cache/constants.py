"""Constants, TTL conventions, and security policies for Redis caching (D14, OCE-75)."""

# ------------------------------------------------------------------------------
# TTL Conventions (Time-To-Live in Seconds)
# ------------------------------------------------------------------------------
TTL_VERY_SHORT = 60  # 1 minute: transient rate limits, locks, security attempts
TTL_SHORT = 300  # 5 minutes: frequently refreshed lists, active sessions
TTL_MEDIUM = 1800  # 30 minutes: tenant status, user roles, permission sets
TTL_STANDARD = 3600  # 1 hour: institution settings, classes, subject catalogs
TTL_LONG = 86400  # 24 hours: academic calendars, national holidays, system configs
TTL_VERY_LONG = 604800  # 7 days: static reference tables, grading scales, board codes

DEFAULT_CACHE_TIMEOUT = TTL_SHORT

# ------------------------------------------------------------------------------
# Sensitive Data Restrictions (Ironclad Security Policy)
# "Cache only approved non-sensitive data; never cache credentials, OTPs, or
# private document contents." (PRD SEC-001, SEC-006, OCE-75)
# ------------------------------------------------------------------------------

# Domains strictly prohibited from any caching
FORBIDDEN_DOMAINS = frozenset(
    {
        "credentials",
        "credential",
        "password",
        "passwords",
        "otp",
        "otps",
        "pin",
        "pins",
        "secret",
        "secrets",
        "private_documents",
        "private_files",
        "document_content",
        "file_content",
    }
)

# Key fragments strictly prohibited across any key
FORBIDDEN_KEY_FRAGMENTS = frozenset(
    {
        "password",
        "plain_pin",
        "pin_hash",
        "otp_code",
        "private_doc",
        "private_file",
        "document_bytes",
    }
)

# Specific allowed sub-namespaces under security domains for rate limiting / lockout
# (These store only attempt counts or lockout timestamps, NEVER credentials)
ALLOWED_AUTH_SECURITY_PREFIXES = frozenset(
    {
        "lockout:",
        "attempts:",
        "throttle:",
        "active_session:",
        "token_revoked:",
    }
)

# Payload dictionary keys strictly prohibited from being cached
FORBIDDEN_PAYLOAD_KEYS = frozenset(
    {
        "password",
        "pin",
        "otp",
        "otp_code",
        "token",
        "secret",
        "secret_key",
        "access_token",
        "refresh_token",
        "private_key",
        "private_content",
        "file_bytes",
        "document_bytes",
    }
)
