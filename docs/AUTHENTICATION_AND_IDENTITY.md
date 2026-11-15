# Amar School — Identity, Memberships & Credential Security (OCE-64)

**Milestone:** M3 — Core Platform (M3.2 / OCE-64)  
**Approved Architecture:** PRD Sections 3.1, 3.3, 4, 7, AUTH-001 through AUTH-007, DEC-02, DEC-07  
**Last Updated:** 2026-11-15  

---

## 1. Overview & Principles

Amar School separates global authentication identity from institution-specific academic profiles and memberships:
- **Global User Identity (`apps.users.models.User`):** The single global account identity anchored to a normalized Bangladeshi phone number.
- **Institution Memberships (`apps.users.models.InstitutionMembership`):** Associates a global user account with a specific institution and role, strictly tenant-scoped (TEN-004).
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

## 3. Institution Memberships & Roles (FR-004, PRD 3.1, 3.3)

A single individual may belong to multiple institutions (e.g. a teacher who instructs at a school in the morning and at a coaching center in the afternoon).

### 3.1 Approved Release-One Roles
| Role Key | Bangla UI Term | Description |
| :--- | :--- | :--- |
| `STUDENT` | শিক্ষার্থী | Enrolled student account |
| `TEACHER` | শিক্ষক | Academic instructor |
| `HEAD_TEACHER` | প্রধান শিক্ষক | Principal school administrator |
| `COACHING_DIRECTOR` | কোচিং পরিচালক | Top-level director for coaching center tenants |
| `AUTHORIZED_STAFF` | অনুমোদিত কর্মী | Institutional administrative staff |

### 3.2 Tenant Isolation on Memberships
- `InstitutionMembership` inherits from `TenantScopedModel`.
- The database table `institution_memberships` includes a mandatory `institution_id` column with composite index `idx_memb_inst_user_role` and unique constraint `("institution", "user", "role")`.
- Queries via `InstitutionMembership.objects` are automatically scoped to the active institution context, guaranteeing that Institution A administrators cannot view or modify memberships of Institution B.

---

## 4. Structured Audit Events

Every critical lifecycle transition and credential modification emits structured audit logs via `apps.users.audit`:

| Event Type | Trigger | Logged Data (Excludes Plaintext PIN) |
| :--- | :--- | :--- |
| `user.registered` | New account registration | `user_id`, `phone_number`, `status` |
| `user.pin_changed` | User changes their own PIN | `user_id`, `phone_number` |
| `user.pin_reset` | Administrative or OTP-verified PIN reset | `user_id`, `phone_number` |
| `user.status_changed` | Account activation / suspension | `user_id`, `phone_number`, `old_status`, `new_status` |
| `membership.created` | User associated with an institution | `membership_id`, `institution_id`, `user_id`, `role`, `status` |
| `membership.status_changed` | Membership status modified | `membership_id`, `institution_id`, `user_id`, `old_status`, `new_status` |

---

## 5. API Endpoints

### User Identity & Credentials
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/users/` | List and search users by `?phone=`. |
| `POST` | `/api/v1/users/` | Register a new user account with phone and PIN. |
| `GET` | `/api/v1/users/<id_or_phone>/` | Retrieve user account details. |
| `PATCH` | `/api/v1/users/<id_or_phone>/` | Update user display name or account status. |
| `POST` | `/api/v1/users/<id>/change-pin/` | Change PIN verifying current PIN first. |
| `POST` | `/api/v1/users/reset-pin/` | Reset PIN by phone number. |

### Institution Memberships
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/institutions/<inst_id>/memberships/` | List all memberships for an institution (tenant-scoped). |
| `POST` | `/api/v1/institutions/<inst_id>/memberships/` | Add a membership associating a user with an institution. |
| `GET` | `/api/v1/institutions/<inst_id>/memberships/<id>/` | Retrieve a specific institution membership. |
| `PATCH` | `/api/v1/institutions/<inst_id>/memberships/<id>/` | Update membership status (`ACTIVE`, `SUSPENDED`, `INACTIVE`). |
