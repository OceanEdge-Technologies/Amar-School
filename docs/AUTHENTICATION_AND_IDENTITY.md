# Amar School — Identity, Memberships, OTP, & Token Lifecycle (OCE-64, OCE-65, OCE-66)

**Milestone:** M3 — Core Platform (M3.2 / OCE-64, M3.3 / OCE-65, M3.4 / OCE-66)  
**Approved Architecture:** PRD Sections 3.1, 3.3, 4, 7, AUTH-001 through AUTH-007, SEC-001 through SEC-006, DEC-02, DEC-07, D08  
**Last Updated:** 2026-11-15  

---

## 1. Overview & Principles

Amar School separates global authentication identity from institution-specific academic profiles and memberships:
- **Global User Identity (`apps.users.models.User`):** The single global account identity anchored to a normalized Bangladeshi phone number.
- **Institution Memberships (`apps.users.models.InstitutionMembership`):** Associates a global user account with a specific institution and role, strictly tenant-scoped (TEN-004).
- **OTP Verification Challenges (`apps.users.models.OTPChallenge`):** Rate-limited, cryptographically hashed one-time password challenges for registration, PIN reset, and identity verification.
- **Session & Token Lifecycle (`apps.users.models.AuthSession` & `apps.users.tokens`):** Short-lived HMAC-SHA256 access tokens and refresh tokens with rotation, family-based replay attack mitigation, and session invalidation on credential changes.
- **Academic Domain Profiles (Deferred to M5):** Detailed student records, roll numbers, teacher designations, class assignments, and enrollments belong strictly in Milestone 5 domain models, keeping core authentication lightweight and secure.

---

## 2. Phone Identifiers & PIN Credentials

### 2.1 Normalized Phone Numbers
- **Canonical Format:** E.164 standard `+8801XXXXXXXXX` (14 characters total: country code `+880` + 11-digit Bangladesh mobile number starting with `013` to `019`).
- **Validation:** Enforced via `apps.users.validators.normalize_phone_number`. Raw inputs such as `01711000000`, `+8801711000000`, `8801711000000`, and `01711-000000` are automatically cleaned, validated against valid operator prefixes, and normalized before storage or query.

### 2.2 PIN Security & Cryptographic Hashing (AUTH-004)
- **PIN Composition:** 4 to 6 numeric digits enforced by `validate_pin_strength`.
- **Trivial PIN Rejection:** Automatically rejects repeating identical digits (`0000`, `1111`) and sequential numbers (`1234`, `4321`, `123456`).
- **One-Way Hashing:** PINs are immediately hashed using Django's cryptographically salted one-way password hashing algorithms (PBKDF2 / Argon2).
- **Plaintext Prohibition:** Plaintext PINs are never persisted to the database and are never recorded in application logs, audit logs, or error traces.

---

## 3. OTP Challenge Lifecycle (AUTH-002, AUTH-003, AUTH-005, DEC-07)

### 3.1 Security Invariants
- **Zero Plaintext Storage:** OTP secrets are NEVER persisted in plaintext to the database (`otp_challenges.otp_hash` stores a salted cryptographic hash).
- **Zero Plaintext Logging:** Application and audit loggers strictly omit raw OTP codes.
- **Short Expiration Window:** Challenges expire after 5 minutes (`OTP_EXPIRY_SECONDS = 300`). Submissions after expiration fail with state `EXPIRED`.
- **Attempt Limits & Brute-Force Lockout:** Up to 5 verification attempts permitted (`OTP_MAX_ATTEMPTS = 5`). Upon 5 failed attempts, challenge status transitions to `FAILED_MAX_ATTEMPTS` and any further attempts (even with correct code) are blocked.
- **Resend Cooldown:** 60-second cooldown required between OTP requests for the same phone and purpose (`OTP_RESEND_COOLDOWN_SECONDS = 60`).
- **Invalidation of Prior Challenges:** Requesting a new OTP challenge invalidates any pending previous challenges for that phone and purpose.
- **Single-Use Verification Tokens & Replay Defense:** Upon successful verification, challenge status transitions to `VERIFIED` and issues a single-use cryptographically secure `verification_token`. The token is immediately consumed and invalidated upon user registration or credential change, preventing replay attacks.
- **Provider-Neutral SMS Contract:** Integrated via `BaseSMSProvider` / `MockSMSProvider` from `apps.common.notifications`. Gateway delivery failures invalidate the challenge and raise clean error responses without exposing secrets.

---

## 4. Institution Memberships, Roles & Approval Gates (FR-004, PRD 3.1, 3.3, DEC-07)

A single individual may belong to multiple institutions (e.g. a teacher who instructs at a school in the morning and at a coaching center in the afternoon).

### 4.1 Approved Release-One Roles
| Role Key | Bangla UI Term | Description |
| :--- | :--- | :--- |
| `STUDENT` | শিক্ষার্থী | Enrolled student account |
| `TEACHER` | শিক্ষক | Academic instructor |
| `HEAD_TEACHER` | প্রধান শিক্ষক | Principal school administrator |
| `COACHING_DIRECTOR` | কোচিং পরিচালক | Top-level director for coaching center tenants |
| `AUTHORIZED_STAFF` | অনুমোদিত কর্মী | Institutional administrative staff |

### 4.2 Membership Statuses & Registration Approval Workflow (DEC-07)
| Status Key | Description |
| :--- | :--- |
| `PENDING` | Pending approval by institution administrator |
| `ACTIVE` | Approved active membership |
| `SUSPENDED` | Temporarily suspended |
| `INACTIVE` | Revoked or rejected |

**Self-Service Onboarding & Approval Workflow:**
1. `mode=create` registration creates an `ACTIVE` institution and makes the OTP-verified creator its `ACTIVE` `HEAD_TEACHER` (school) or `COACHING_DIRECTOR` (coaching center). No platform-admin bootstrap is required.
2. `mode=join` registration creates an `ACTIVE` global user account and a `PENDING` institution membership. The user may sign in to the limited waiting screen only; every tenant endpoint still requires an `ACTIVE` membership.
3. Institutional Approval:
   - For School tenants: `HEAD_TEACHER` or `AUTHORIZED_STAFF` approves (`/approve/`) or rejects (`/reject/`).
   - For Coaching Center tenants: `COACHING_DIRECTOR` or `AUTHORIZED_STAFF` approves or rejects.
   - Approving a teacher provisions a `TeacherProfile`; approving a student can provision a `StudentProfile` and enrollment.
4. Upon approval the `membership.status` transitions to `ACTIVE` and full tenant features unlock.
5. Cross-institution administrators, regular teachers, and students are strictly blocked with 403 Forbidden (tenant isolation and role-based access enforced).

See [`SELF_SERVE_ONBOARDING.md`](SELF_SERVE_ONBOARDING.md) for the full flow and API contract.

---

## 5. Authentication, Session & Token Lifecycle (AUTH-001, AUTH-005, AUTH-006, SEC-001, SEC-004, SEC-005, SEC-006, D08)

### 5.1 Token Architecture & Cryptographic Security
- **HMAC-SHA256 Compact Tokens (`apps.users.tokens`):** Signed using `settings.SECRET_KEY` and constant-time signature verification (`hmac.compare_digest`).
- **Short-Lived Access Tokens (AUTH-006):** 15-minute lifetime (`AUTH_ACCESS_TOKEN_LIFETIME = 900`). Carries user subject (`sub`), phone number, unique `jti`, and token `type = "access"`.
- **Refresh Tokens with Rotation (SEC-004, D08 Section 4):** 7-day lifetime (`AUTH_REFRESH_TOKEN_LIFETIME = 604800`). Carries unique `jti`, token `type = "refresh"`, and token `family_id`.
- **Server-Side Session Storage (`apps.users.models.AuthSession`):**
  - **Zero Plaintext Token Storage:** Database persists only a SHA-256 hash (`token_hash`) of the refresh token. If the database is compromised, valid refresh tokens cannot be recovered.
  - **Multi-Device Support (SEC-005):** Unlimited simultaneous sessions across devices. Each device receives a distinct session and token family.

### 5.2 Refresh Token Rotation & Replay Attack Defense (D08 Section 4)
- **Token Rotation:** Every `/api/v1/auth/refresh/` invocation rotates the refresh token. The previous token is marked `rotated_at = now()`, and a new access/refresh pair is issued in the same `family_id`.
- **Replay Attack Mitigation:** If a previously rotated or revoked refresh token is presented, the system immediately recognizes a replay attempt. **All sessions in that token family (`family_id`) are instantly revoked**, and an `auth.token.replay_detected` security audit event is logged.

### 5.3 Brute-Force Lockout & Abuse Protections (SEC-006, AUTH-005)
- **30-Minute Lockout:** After 5 consecutive failed PIN verification attempts, the account is locked for 30 minutes (`AUTH_LOGIN_LOCKOUT_SECONDS = 1800`).
- **Distributed Cache Tracking:** Tracked via Redis cache keys (`as:{env}:global:auth:attempts:{phone}` and `as:{env}:global:auth:lockout:{phone}`).
- **Lockout Enforcement:** Subsequent login attempts during lockout immediately return HTTP 429 Too Many Requests, blocking brute-force attacks even if the attacker guesses the valid PIN.
- **Generic Failure Responses (D08 Section 3.2):** Failed attempts return identical generic messages (`Invalid phone number or PIN.`) without revealing whether the phone number is registered.
- **Successful Login Reset:** A successful login clears the failed attempt counter.

### 5.4 Credential Change Session Invalidation Policy (D08 Section 4)
- Changing a PIN (`change_pin`), resetting a PIN (`reset_pin`, `reset_pin_with_otp`), or transitioning user status to `SUSPENDED`/`INACTIVE` automatically revokes all active `AuthSession` records for that user across all devices.

### 5.5 Cookie & Header Transport
- **Dual Transport:**
  - Header: `Authorization: Bearer <access_token>`.
  - Cookies: Automatically sets `access_token` and `refresh_token` as `HttpOnly`, `SameSite=Lax`, and `Secure` (in production).
- **Frontend Error Contracts:**
  - `401 Unauthorized`: Access token missing, expired, or invalid. Frontend initiates silent token renewal via `/api/v1/auth/refresh/` using refresh token. If renewal fails, redirects to login.
  - `403 Forbidden`: Authenticated user lacks required institutional role or is attempting cross-tenant access to an institution without an active membership.

---

## 6. Structured Audit Events

Every critical lifecycle transition, credential modification, and OTP event emits structured audit logs via `apps.users.audit`:

| Event Type | Trigger | Logged Data (Excludes Plaintext PIN / OTP / Tokens) |
| :--- | :--- | :--- |
| `auth.login.success` | Successful phone + PIN login | `user_id`, `phone_number`, `ip_address`, `user_agent` |
| `auth.login.failed` | Incorrect PIN or non-existent account | `phone_number`, `reason`, `attempts_remaining`, `ip_address` |
| `auth.account.locked` | Account locked after 5 failed attempts | `phone_number`, `lockout_duration_seconds`, `ip_address` |
| `auth.token.refreshed` | Successful token rotation | `user_id`, `jti` |
| `auth.token.revoked` | Token revocation / logout | `user_id`, `jti`, `reason` |
| `auth.token.replay_detected` | Replay attack detected on rotated token | `user_id`, `jti`, `ip_address` |
| `auth.sessions.all_revoked` | All user sessions revoked on security event | `user_id`, `reason` |
| `user.registered` | New account registration | `user_id`, `phone_number`, `status` |
| `user.pin_changed` | User changes their own PIN | `user_id`, `phone_number` |
| `user.pin_reset` | Administrative or OTP-verified PIN reset | `user_id`, `phone_number` |
| `user.status_changed` | Account activation / suspension | `user_id`, `phone_number`, `old_status`, `new_status` |
| `membership.created` | User associated with an institution | `membership_id`, `institution_id`, `user_id`, `role`, `status` |
| `membership.status_changed` | Membership status modified | `membership_id`, `institution_id`, `user_id`, `old_status`, `new_status` |
| `membership.approved` | Administrator approves pending membership | `membership_id`, `institution_id`, `user_id`, `role` |
| `membership.rejected` | Administrator rejects pending membership | `membership_id`, `institution_id`, `user_id`, `role`, `reason` |
| `otp.requested` | Verification code requested | `challenge_id`, `phone_number`, `purpose`, `institution_id` |
| `otp.verified` | Verification code successfully verified | `challenge_id`, `phone_number`, `purpose`, `institution_id`, `attempts` |
| `otp.failed` | Failed verification attempt | `challenge_id`, `phone_number`, `purpose`, `reason`, `attempts`, `status` |

---

## 7. API Endpoints

### Authentication, Sessions & Token Lifecycle
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login/` | Authenticate using phone + PIN; returns tokens, memberships, sets cookies. |
| `POST` | `/api/v1/auth/refresh/` | Rotate refresh token and issue new access token (with replay defense). |
| `POST` | `/api/v1/auth/logout/` | Revoke current session (or all devices) and clear cookies. |
| `GET` | `/api/v1/auth/me/` | Return authenticated user profile and available active memberships (no PIN). |
| `GET` | `/api/v1/me/memberships/` | List memberships available to the authenticated person. |

### OTP Challenges & Registration
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/v1/auth/otp/request/` | Request an OTP challenge for registration, PIN reset, or login. |
| `POST` | `/api/v1/auth/otp/verify/` | Verify submitted OTP code and receive a single-use verification token. |
| `POST` | `/api/v1/auth/register/` | Self-register account verified via OTP token (creates pending membership if institution requested). |

### User Identity & Credentials
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/users/` | List and search users by `?phone=`. |
| `POST` | `/api/v1/users/` | Register a new user account with phone and PIN (administrative). |
| `GET` | `/api/v1/users/<id_or_phone>/` | Retrieve user account details. |
| `PATCH` | `/api/v1/users/<id_or_phone>/` | Update user display name or account status. |
| `POST` | `/api/v1/users/<id>/change-pin/` | Change PIN verifying current PIN first (invalidates active sessions). |
| `POST` | `/api/v1/users/reset-pin/` | Reset PIN by phone number (invalidates active sessions). |

### Institution Memberships & Approval Gates
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/institutions/<inst_id>/memberships/` | List all memberships for an institution (tenant-scoped). |
| `POST` | `/api/v1/institutions/<inst_id>/memberships/` | Add a membership associating a user with an institution. |
| `GET` | `/api/v1/institutions/<inst_id>/memberships/<id>/` | Retrieve a specific institution membership. |
| `PATCH` | `/api/v1/institutions/<inst_id>/memberships/<id>/` | Update membership status (`ACTIVE`, `SUSPENDED`, `INACTIVE`). |
| `POST` | `/api/v1/institutions/<inst_id>/memberships/<id>/approve/` | Approve a pending membership (Head Teacher / Coaching Director / Staff). |
| `POST` | `/api/v1/institutions/<inst_id>/memberships/<id>/reject/` | Reject a pending membership with optional reason. |
