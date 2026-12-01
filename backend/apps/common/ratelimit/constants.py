"""Constants, scopes, and default rates for API rate limiting and abuse protection (D14, OCE-76)."""

# ------------------------------------------------------------------------------
# Standard Rate Limit Scopes
# ------------------------------------------------------------------------------
SCOPE_GLOBAL = "global"
SCOPE_LOGIN = "login"
SCOPE_OTP_REQUEST = "otp_request"
SCOPE_OTP_VERIFY = "otp_verify"
SCOPE_OTP_STATUS = "otp_status"
SCOPE_FILE_UPLOAD = "file_upload"
SCOPE_BULK_IMPORT = "bulk_import"
SCOPE_SMS_DISPATCH = "sms_dispatch"
SCOPE_NOTIFICATION = "notification"

# ------------------------------------------------------------------------------
# Rate Limiting Dimensions
# ------------------------------------------------------------------------------
DIMENSION_IP = "ip"
DIMENSION_USER = "user"
DIMENSION_TENANT = "tenant"
DIMENSION_ACTION = "action"

# ------------------------------------------------------------------------------
# Default Rate Limits (Format: "<count>/<duration_unit>" e.g. "5/m", "3/15m", "100/h")
# Units: 's' (seconds), 'm' (minutes), 'h' (hours), 'd' (days)
# ------------------------------------------------------------------------------
DEFAULT_RATES = {
    # Login: 10 attempts per minute per IP to mitigate rapid distributed burst abuse (SEC-006)
    SCOPE_LOGIN: "10/m",
    # OTP Challenge: 30 requests per 15 minutes per phone/IP (repeat requests are
    # idempotent and do not dispatch another SMS unless the cooldown has elapsed).
    SCOPE_OTP_REQUEST: "30/15m",
    # OTP Verification: 10 attempts per 15 minutes per phone/challenge
    SCOPE_OTP_VERIFY: "10/15m",
    # OTP status polling: 120 reads per minute per phone/IP
    SCOPE_OTP_STATUS: "120/m",
    # File Uploads: 30 uploads per minute per user/tenant
    SCOPE_FILE_UPLOAD: "30/m",
    # Bulk Imports: 10 import batches per hour per tenant
    SCOPE_BULK_IMPORT: "10/h",
    # SMS Dispatch: 20 SMS per recipient per hour
    SCOPE_SMS_DISPATCH: "20/h",
    # Notifications: 60 dispatches per minute per tenant
    SCOPE_NOTIFICATION: "60/m",
    # General Authenticated User Traffic: 1000 requests per minute
    "user_default": "1000/m",
    # General Anonymous Traffic: 100 requests per minute
    "anon_default": "100/m",
}

# Generic error message to prevent account existence enumeration (D08 Section 3.2, SEC-006)
GENERIC_THROTTLED_MESSAGE = "Request was throttled. Please try again later."
