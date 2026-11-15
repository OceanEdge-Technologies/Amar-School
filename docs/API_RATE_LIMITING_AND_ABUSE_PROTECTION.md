# API Rate Limiting and Abuse-Protection Service (M4.6, OCE-76)

**Authority:** D14, D08, D17, PRD Section 7, 10, AUTH-003, AUTH-005, SEC-006, NFR-007  
**Status:** Approved & Implemented  
**Date:** 2026-11-15  

---

## 1. Overview & Architectural Principles

Amar School implements a centralized, multi-dimensional rate limiting and abuse-protection framework designed to safeguard sensitive endpoints against brute-force attacks, distributed burst abuse, credential stuffing, and resource exhaustion.

### Core Guarantees

1. **Multi-Tenant Isolation (D14):**
   Rate limits are partitioned by tenant, ensuring that activity or abuse within Institution A never exhausts rate limit quotas or causes false-positive throttling for Institution B.
2. **Account Existence Privacy (SEC-006, D08 Section 3.2):**
   Throttling on authentication and OTP endpoints returns identical error responses and `Retry-After` metadata whether a phone number is registered or completely non-existent, eliminating enumeration vectors.
3. **Safe Degradation Layer:**
   The `RateLimiter` is backed by Redis application cache (`redis_cache` on port 6380). If Redis is unreachable or experiences a transient outage, the service degrades gracefully to an in-process thread-safe fallback, logging structured warnings and never crashing core business transactions.
4. **Standard HTTP 429 Contracts:**
   Throttled requests receive standard headers:
   - `Retry-After: <seconds>`
   - `X-RateLimit-Limit: <limit>`
   - `X-RateLimit-Remaining: 0`
   - `X-RateLimit-Reset: <timestamp>`

---

## 2. Multi-Tenant Key Schema (D14)

All throttle counters adhere to the approved D14 multi-tenant key schema:

$$\text{Key} = \text{as}:\{\text{env}\}:\{\text{tenant\_id} \mid \text{global}\}:\text{auth}:\text{throttle}:\{\text{scope}\}:\{\text{identifier}\}$$

### Examples

- **Login IP + Phone Throttling (Global Scope):**  
  `as:production:global:auth:throttle:login:ip:203.0.113.195:phone:01711000000`
- **File Upload Throttling (Tenant-Scoped):**  
  `as:production:12:auth:throttle:file_upload:user:45`
- **Bulk Import Throttling (Tenant-Scoped):**  
  `as:production:12:auth:throttle:bulk_import:tenant:12`

---

## 3. Standard Scopes & Default Rates

Configured centrally in `apps.common.ratelimit.constants` and customizable via `settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`:

| Scope | Default Rate | Target Endpoints | Purpose |
| :--- | :--- | :--- | :--- |
| `login` | `10/m` | `/api/v1/auth/login/` | Mitigate rapid script/brute-force abuse; works with 30-min account lockout (SEC-006). |
| `otp_request` | `5/15m` | `/api/v1/auth/otp/request/` | Prevent SMS flooding and telecommunication exhaustion. |
| `otp_verify` | `10/15m` | `/api/v1/auth/otp/verify/` | Block OTP brute-force code guessing. |
| `file_upload` | `30/m` | `/api/v1/institutions/<id>/files/upload/` | Protect storage bandwidth and virus scanning compute. |
| `bulk_import` | `10/h` | `/api/v1/institutions/<id>/imports/` | Prevent database locks from concurrent large spreadsheets. |
| `sms_dispatch`| `20/h` | `/api/v1/institutions/<id>/sms/send/` | Prevent bulk spamming and gateway abuse. |
| `notification`| `60/m` | `/api/v1/institutions/<id>/notifications/dispatch/` | Bounded fan-out alerting rate. |

---

## 4. DRF Throttling Classes

Custom throttle classes inheriting from `BaseAbuseThrottle`:

- `LoginRateThrottle`: Enforces IP and phone throttling on authentication endpoints.
- `OTPRateThrottle`: Enforces IP and phone throttling on SMS OTP request/verify flows.
- `FileUploadRateThrottle`: Enforces user and tenant upload quotas.
- `BulkImportRateThrottle`: Enforces tenant-level batch import limits.
- `SMSDispatchRateThrottle`: Enforces tenant broadcast quotas.
- `ScopedAbuseThrottle`: Declarative throttle resolving `throttle_scope = '...'` on views.

### Usage in API Views

```python
from rest_framework.views import APIView
from apps.common.ratelimit import LoginRateThrottle

class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]
    
    def post(self, request):
        ...
```

---

## 5. Service & Decorator Usage

### Programmatic Rate Limiter

```python
from apps.common.ratelimit import rate_limiter

result = rate_limiter.check_rate_limit(
    scope="custom_action",
    identifier=f"user:{user.id}",
    limit=5,
    window=60,
    tenant_id=tenant.id,
)

if not result.allowed:
    logger.warning("Throttled user %s. Retry after %ss", user.id, result.retry_after)
```

### Method / View Decorator

```python
from apps.common.ratelimit import rate_limit

@rate_limit(rate="5/m", scope="sensitive_operation", key="ip")
def sensitive_view(request):
    ...
```

---

## 6. Safe Degradation & Resilience

When the Redis cache server is temporarily unavailable or recovering:

1. `RateLimiter` catches Redis network errors (`ConnectionError`, `TimeoutError`).
2. A structured `WARNING` log is recorded.
3. The engine falls back to an in-process thread-safe dictionary (`_local_fallback`), preserving rate limiting protection within each worker process.
4. Core writes, database transactions, and user logins are **never** blocked or crashed due to caching infrastructure issues.
