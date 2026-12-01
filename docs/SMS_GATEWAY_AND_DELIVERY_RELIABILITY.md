# SMS Gateway Adapter, Delivery Reliability, and Encoding (M4.3, OCE-73)

**Issue:** [OCE-73](https://linear.app/oceanedge/issue/OCE-73/m43-sms-gateway-adapter-and-delivery-reliability)  
**Milestone:** M4 — Async Workflows, Integrations & Operational Foundations  
**Document Version:** 1.0  
**Authority:** D17, D24, D14, D04 (Section 5), D06 (Section 4.6), D08 (Section 7, 9)  

---

## 1. Architectural Scope & Objectives

The SMS Gateway Adapter and Delivery Reliability subsystem provides an enterprise-grade, telecommunications-accurate, provider-neutral SMS infrastructure for Amar School. It powers:
- **Authentication:** M3 OTP verification for login, registration, and credential recovery.
- **Academic Communications:** M5 guardian alerts for student attendance, exam result publications, emergency school notices, and fees.

### Key Invariants
- **Provider Portability (D17):** Abstracted through `BaseSMSProvider`. Zero-cost local development and deterministic CI testing run against `MockSMSProvider`. Commercial Bangladesh telco aggregator selection (e.g. SSL Wireless, BulkSMS BD) is deferred to deployment sign-off.
- **Telecom-Accurate Multipart Calculations:** Accurately calculates billable SMS parts across GSM 7-bit (160 chars single / 153 chars multi-part) and UCS-2 Unicode for Bengali script (70 chars single / 67 chars multi-part).
- **Sensitive Content Masking (AUTH-004, D08 Section 9):** Raw OTP verification codes are masked (`******`) prior to database persistence and structured audit logging. Raw codes exist only in memory during telco transmission.
- **Idempotency & Double-Billing Defense:** Supports `idempotency_key` deduplication. Duplicate requests return existing delivery records without re-dispatching to telco aggregators.
- **Abuse Protection & Rate Limiting:** Enforces recipient throttling (max 20 SMS per recipient per hour) via Redis cache to prevent notification flooding.
- **Asynchronous Execution & Bounded Retries:** Outbound messages dispatch through Celery on the dedicated `notifications` queue with bounded exponential backoff (up to 3 retries) and dead-letter capture.
- **Strict Server-Side Access Control (D04 Section 5):** SMS inspection and sending endpoints are restricted strictly to `HEAD_TEACHER`, `COACHING_DIRECTOR`, and `AUTHORIZED_STAFF`. Teachers and students are rejected with `403 Forbidden`.

---

## 2. Bangladesh Telco Aggregator Requirements & Integration Patterns

Based on research across Bangladesh SMS aggregators (SSL Wireless, BulkSMS BD, Infobip):

```text
┌─────────────────────────────────────────────────────────────┐
│                       Amar School                           │
│                     (SMSService)                            │
└──────────────┬───────────────────────────────┬──────────────┘
               │                               │
               ▼                               ▼
┌─────────────────────────────┐ ┌─────────────────────────────┐
│       MockSMSProvider       │ │    HTTPGatewaySMSProvider   │
│  - Zero-Cost Dev & Testing  │ │  - Pluggable Webhook/POST   │
│  - In-Memory Outbox Log     │ │  - Normalized Result Schema │
│  - Error Simulation         │ │  - Masked Sender ID Support │
└─────────────────────────────┘ └─────────────────────────────┘
```

### 2.1 Alphanumeric Masking vs. Non-Masking
- **Masking:** Institutional sender IDs (e.g. `AMAR_SCHOOL`, `DHS_DHAKA`) must be registered with Bangladesh Telecommunication Regulatory Commission (BTRC). Aggregators require prior KYC approval.
- **Non-Masking:** Standard 11-digit numeric sender numbers used as fallback when masking is pending.

### 2.2 Character Encoding & Part Sizing
- **English (GSM-7):** 160 characters for 1 part; 153 characters/part for multi-part concatenated SMS. Extended characters (`€`, `[`, `]`, `^`, `{`, `}`) count as 2 characters.
- **Bangla (UCS-2 / UTF-16):** Presence of any Bengali character forces UCS-2 encoding: 70 characters for 1 part; 67 characters/part for multi-part concatenated SMS.

### 2.3 Status Normalization

| Gateway Response | Normalized Status | Meaning |
| :--- | :--- | :--- |
| `SUCCESS` / `DELIVRD` / `200` | `DELIVERED` | Handset received confirmation |
| `SUBMITTED` / `QUEUED` / `ACCEPTD` | `QUEUED` | Accepted by telecom carrier |
| `FAILED` / `UNDELIV` / `EXPIRED` | `FAILED` | Transient network error or telco timeout |
| `REJECTED` / `DND` / `INVALID_NUM` | `REJECTED` | Permanent error (Do Not Disturb, invalid number) |

---

## 3. Multipart Calculation & Encoding Utilities

Implemented in `apps.common.notifications.encoding.calculate_sms_parts`:

```python
parts, encoding, effective_len = calculate_sms_parts("আপনার সন্তানের উপস্থিতি: উপস্থিত।")
# Returns: (1, 'UCS-2', 39)

parts, encoding, effective_len = calculate_sms_parts("A" * 165)
# Returns: (2, 'GSM-7', 165)
```

---

## 4. Data Model Schema (`sms_messages`)

Defined in `apps.common.notifications.models.SMSMessage`:

```python
class SMSMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column="institution_id",
        related_name="sms_messages",
    )
    recipient_phone = models.CharField(max_length=20, db_index=True)
    message_text = models.TextField()  # Sanitized/masked
    sender_id = models.CharField(max_length=50, default="AMAR_SCHOOL")
    purpose = models.CharField(max_length=50, choices=SMSPurpose.choices, db_index=True)
    provider = models.CharField(max_length=50, default="mock")
    provider_message_id = models.CharField(max_length=150, blank=True, default="", db_index=True)
    status = models.CharField(max_length=30, choices=SMSDeliveryStatus.choices, default=SMSDeliveryStatus.PENDING, db_index=True)
    parts_count = models.PositiveIntegerField(default=1)
    encoding = models.CharField(max_length=20, default="GSM-7")
    error_code = models.CharField(max_length=100, blank=True, default="")
    error_message = models.TextField(blank=True, default="")
    retry_count = models.PositiveIntegerField(default=0)
    idempotency_key = models.CharField(max_length=150, blank=True, null=True, db_index=True)
    sent_by_user = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
```

**Indexes:**
- `(institution, status, created_at)`
- `(institution, purpose, created_at)`
- `(recipient_phone, created_at)`
- `(institution, idempotency_key)`

---

## 5. Security Invariants & OTP Masking

- **Database Masking:** In `apps.common.notifications.services.mask_sensitive_sms_content`, any text for `SMSPurpose.OTP` or containing verification codes is transformed:
  `"Amar School verification code: 582914. Valid for 5 minutes."`  
  &rarr; `"Amar School verification code: ******. Valid for 5 minutes."`
- **Audit Sanitization:** Audit events `sms.dispatched` and `sms.failed` record recipient, parts count, and provider ID, but strictly omit raw authentication tokens.
- **Log Redaction:** Loggers never output verification codes.

---

## 6. Rate Limiting & Abuse Defense

- **Recipient Throttle:** Keyed in Redis cache as `as:ratelimit:sms:recipient:<phone>` with a 1-hour sliding TTL.
- **Threshold:** Maximum 20 SMS per recipient per hour. Exceeding attempts immediately raise `SMSRateLimitExceededError` before calling gateways.

---

## 7. REST API Endpoints

All endpoints require authentication and an active membership in the target institution.

| Endpoint | Method | Permitted Roles | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/institutions/<id>/sms/` | `GET` | Head Teacher, Coaching Director, Authorized Staff | List SMS logs with filters (`status`, `purpose`, `recipient_phone`, date ranges) |
| `/api/v1/institutions/<id>/sms/<id>/` | `GET` | Head Teacher, Coaching Director, Authorized Staff | Retrieve single SMS delivery detail and status |
| `/api/v1/institutions/<id>/sms/send/` | `POST` | Head Teacher, Coaching Director, Authorized Staff | Dispatch single or bulk outbound SMS |
| `/api/v1/dev/messages/` | `GET`, `DELETE` | Local Dev Only (`DEBUG=True`) | Inspect or clear mock SMS and push outbox |

*Note: Teachers and Students attempting to access institutional SMS endpoints are rejected with `403 Forbidden`.*

---

## 8. Verification & Test Suite

The test suite in `apps/common/tests/test_sms.py` (20 automated tests) validates:
1. **Encoding & Multipart:** GSM-7 single/multi-part (160/153 boundary), extended character weight, Bangla UCS-2 single/multi-part (70/67 boundary).
2. **Content Redaction:** Masking OTP verification codes to `******` in persistent storage while preserving transmission content.
3. **Idempotency:** Preventing duplicate dispatch on identical `idempotency_key`.
4. **Rate Limiting:** Blocking dispatches beyond 20 SMS/hour per recipient.
5. **Gateway Failures:** Handling transient and permanent errors gracefully with audit trail updates.
6. **Background Tasks:** Executing Celery delivery and exponential backoff retry.
7. **REST APIs & Security:** Tenant isolation, role-based authorization (Staff allowed; Teacher/Student rejected with 403).

---

## 9. OTP Resend & Delivery Truth (AUTH-002, AUTH-003)

OTP requests are idempotent so a delayed SMS does not invalidate the code the user is waiting for.

| Rule | Value |
| :--- | :--- |
| Resend countdown | 5 minutes (`OTP_RESEND_COOLDOWN_SECONDS=300`) |
| Send attempts per OTP | 3 total: initial + 2 resends (`OTP_MAX_SEND_ATTEMPTS=3`) |
| Hard OTP lifetime | 15 minutes (`OTP_MAX_TOTAL_LIFETIME_SECONDS=900`) |
| Provider failure retry | 10 seconds (`OTP_PROVIDER_FAILURE_RETRY_SECONDS=10`) |
| Code storage | Random nonce + hash; the code is re-derived with HMAC and never stored in plaintext |

- Repeat requests inside the countdown return the same `challenge_id` and OTP with `reused=true`; no second SMS is dispatched.
- A resend after the countdown re-sends the **same** code and extends validity by another 5 minutes.
- After three accepted sends, further requests return an informational `attempts_exhausted` notice and no SMS.
- Each dispatch is recorded in `sms_messages` with `purpose=OTP`, `institution=NULL` (platform-wide), the provider message ID, and its status.
- `GET /api/v1/auth/otp/status/?challenge_id=<uuid>&phone_number=<number>` returns safe delivery state and countdowns.

### Delivery states

| State | Meaning |
| :--- | :--- |
| `PENDING` | No provider dispatch has completed yet |
| `SUBMITTED` | Provider accepted the message (`202` for BulkSMSBD) |
| `UNCONFIRMED` | Accepted, but no delivery confirmation after `OTP_DELIVERY_STUCK_SECONDS` |
| `DELIVERED` | Provider DLR, or the user successfully verified the code |
| `FAILED` / `REJECTED` | Provider rejected or could not accept the message |

BulkSMSBD's documented API confirms submission only; it does not expose a documented DLR endpoint. Until a DLR API/webhook is added, `SUBMITTED` and `UNCONFIRMED` are the honest states. Successful OTP verification marks the latest dispatch `DELIVERED` with `confirmed_by=user_verification`.
