# Amar School — Identity, Memberships, OTP & Registration Approval (OCE-64, OCE-65)

**Milestone:** M3 — Core Platform (M3.2 / OCE-64, M3.3 / OCE-65)  
**Approved Architecture:** PRD Sections 3.1, 3.3, 4, 7, AUTH-001 through AUTH-007, DEC-02, DEC-07  
**Last Updated:** 2026-11-15  

---

## 1. Overview & Principles

Amar School separates global authentication identity from institution-specific academic profiles and memberships:
- **Global User Identity (`apps.users.models.User`):** The single global account identity anchored to a normalized Bangladeshi phone number.
- **Institution Memberships (`apps.users.models.InstitutionMembership`):** Associates a global user account with a specific institution and role, strictly tenant-scoped (TEN-004).
- **OTP Verification Challenges (`apps.users.models.OTPChallenge`):** Rate-limited, cryptographically hashed one-time password challenges for registration, PIN reset, and identity verification.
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

**Approval Workflow:**
1. Self-registration with an institution request creates user with `status = PENDING` and membership with `status = PENDING`.
2. Institutional Approval:
   - For School tenants: `HEAD_TEACHER` or `AUTHORIZED_STAFF` approves (`/approve/`) or rejects (`/reject/`).
   - For Coaching Center tenants: `COACHING_DIRECTOR` or `AUTHORIZED_STAFF` approves or rejects.
3. Upon approval:
   - `membership.status` transitions to `ACTIVE`.
   - `user.status` transitions to `ACTIVE` (`is_active = True`).
4. Cross-institution administrators, regular teachers, and students are strictly blocked with 403 Forbidden (tenant isolation and role-based access enforced).

---

## 5. Structured Audit Events

Every critical lifecycle transition, credential modification, and OTP event emits structured audit logs via `apps.users.audit`:

| Event Type | Trigger | Logged Data (Excludes Plaintext PIN / OTP) |
| :--- | :--- | :--- |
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

## 6. API Endpoints

### Authentication & OTP Challenges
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
| `POST` | `/api/v1/users/<id>/change-pin/` | Change PIN verifying current PIN first. |
| `POST` | `/api/v1/users/reset-pin/` | Reset PIN by phone number. |

### Institution Memberships & Approval Gates
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/institutions/<inst_id>/memberships/` | List all memberships for an institution (tenant-scoped). |
| `POST` | `/api/v1/institutions/<inst_id>/memberships/` | Add a membership associating a user with an institution. |
| `GET` | `/api/v1/institutions/<inst_id>/memberships/<id>/` | Retrieve a specific institution membership. |
| `PATCH` | `/api/v1/institutions/<inst_id>/memberships/<id>/` | Update membership status (`ACTIVE`, `SUSPENDED`, `INACTIVE`). |
| `POST` | `/api/v1/institutions/<inst_id>/memberships/<id>/approve/` | Approve a pending membership (Head Teacher / Coaching Director / Staff). |
| `POST` | `/api/v1/institutions/<inst_id>/memberships/<id>/reject/` | Reject a pending membership with optional reason. |
