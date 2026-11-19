# Central Audit Log Foundation Specification (M3.7, OCE-69)

**Issue:** [OCE-69](https://linear.app/oceanedge/issue/OCE-69/m37-central-audit-log-foundation)  
**Milestone:** M3 — Core Platform (Tenancy, Login, Permissions)  
**Document Version:** 1.0  
**Authority:** D06 (Database Design Section 13.3, 15, 16), D08 (Authentication and Security Section 9), D04 (Roles and Permissions Matrix v1.0 Section 5)  

---

## 1. Architectural Scope & Objectives

The Central Audit Log Foundation provides shared, append-only, tenant-isolated audit log persistence, payload sanitization, and query services for Amar School.

Every security-sensitive event, administrative change, authentication lifecycle transition, workflow override, and document deletion is persisted to immutable audit storage while strictly redacting all credentials, PINs, OTP codes, and authentication tokens.

### Key Invariants
- **Append-Only Immutability:** Audit records can never be updated or deleted through the application or ORM. Any attempt to modify or delete an audit event raises `PermissionDenied`.
- **Tenant Isolation (PRD TEN-005, TEN-006):** Institution audit trails are strictly scoped to the active tenant. Events from School A cannot be queried or viewed by School B. Platform-level events (`institution = None`) are completely isolated from tenant queries.
- **Zero Plaintext Secrets (PRD AUTH-004, D08 Section 9):** Payloads (`before_data`, `after_data`, `metadata`) are recursively scrubbed to ensure passwords, PINs, OTPs, auth tokens, session cookies, and secrets are replaced with `"[REDACTED]"`.
- **Role-Based Access (D04 Section 5):** Only administrative roles (`HEAD_TEACHER`, `COACHING_DIRECTOR`, and `AUTHORIZED_STAFF`) are granted `PermissionKey.AUDIT_VIEW`. Standard `TEACHER` and `STUDENT` roles are denied access (`403 Forbidden`).
- **End-to-End Correlation Tracing:** All audit events capture the current `request_id` from correlation context for distributed tracing across services and logs.

---

## 2. Data Model: `audit_events`

Defined in `apps/common/audit/models.py`:

| Field | Type | Nullable | Description / Constraints |
| :--- | :--- | :--- | :--- |
| `id` | `UUIDField` (PK) | No | Unique immutable identifier (default: `uuid.uuid4`). |
| `institution_id` | `ForeignKey` (`institutions.Institution`) | Yes | Target institution. `NULL` strictly reserved for platform-level events. `on_delete=PROTECT`. |
| `actor_user_id` | `ForeignKey` (`users.User`) | Yes | Actor user reference. `NULL` if anonymous, system, or unauthenticated. `on_delete=SET_NULL`. |
| `actor_membership_id` | `ForeignKey` (`users.InstitutionMembership`) | Yes | Actor membership in active institution. `on_delete=SET_NULL`. |
| `actor_label` | `CharField(255)` | No | Descriptive identifier (e.g. phone number, service name, or "system") if user record is absent. |
| `action_code` | `CharField(100)` | No | Dot-notated action name (e.g. `auth.login.success`, `leave.student.override`). Indexed. |
| `entity_type` | `CharField(100)` | No | Target domain entity type (e.g. `user`, `guardian`, `student_document`). Indexed. |
| `entity_id` | `CharField(255)` | Yes | String representation of target entity primary key / UUID. Indexed. |
| `occurred_at` | `DateTimeField` | No | Timezone-aware timestamp (default: `timezone.now`). Indexed. |
| `request_id` | `CharField(100)` | Yes | Request correlation ID for end-to-end tracing. Indexed. |
| `source` | `CharField(30)` | No | Origin of event: `API`, `JOB`, or `SYSTEM` (`AuditSource` enum). Indexed. |
| `ip_address` | `GenericIPAddressField` | Yes | Client IPv4 or IPv6 address. |
| `user_agent` | `CharField(512)` | No | Client User-Agent string. |
| `before_data` | `JSONField` | Yes | Sanitized state of entity before mutation. |
| `after_data` | `JSONField` | Yes | Sanitized state of entity after mutation. |
| `metadata` | `JSONField` | Yes | Sanitized operational context and parameters. |

### Database Indexes (D06 Section 13.3 & 15)
- `audit_inst_occurred_idx`: `(institution_id, occurred_at)` — Optimized for tenant chronological timeline queries.
- `audit_inst_action_idx`: `(institution_id, action_code)` — Optimized for filtering tenant actions.
- `audit_inst_entity_idx`: `(institution_id, entity_type, entity_id)` — Optimized for object-level audit history.
- `audit_actor_occurred_idx`: `(actor_user_id, occurred_at)` — Optimized for actor timeline analysis.
- `audit_request_id_idx`: `(request_id)` — Optimized for correlation tracing across distributed requests.
- `audit_occurred_at_idx`: `(occurred_at)` — Global chronological ordering.

---

## 3. Append-Only Immutability Safeguards

1. **Model `.save()`:** Checks `if not self._state.adding or kwargs.get("force_update"): raise PermissionDenied(...)`.
2. **Model `.delete()`:** Always raises `PermissionDenied(...)`.
3. **Queryset `.update()`:** Overridden in `AuditEventQuerySet` to raise `PermissionDenied(...)`.
4. **Queryset `.delete()`:** Overridden in `AuditEventQuerySet` to raise `PermissionDenied(...)`.

---

## 4. Recursive Payload Sanitization

`sanitize_audit_payload(value: Any) -> Any` in `apps/common/audit/services.py` recursively scrubs payloads before saving to database or emission to loggers.

Keys matching the following substrings (case-insensitive) are redacted to `"[REDACTED]"`:
- `password`, `pin`, `new_pin`, `old_pin`, `confirm_pin`
- `otp`, `otp_code`, `otp_hash`, `otp_secret`
- `secret`, `token`, `access_token`, `refresh_token`, `jwt`, `jti`
- `authorization`, `cookie`, `sessionid`, `csrf`
- `access_key`, `private_key`, `credit_card`, `cvv`

---

## 5. Service Layer Interface

### `record_audit_event(...) -> AuditEvent`
Persists a new immutable audit record and emits a structured log to `apps.common.audit`:
- Resolves tenant context from explicit parameters or active `get_current_tenant_id()`.
- Automatically captures correlation `request_id` from execution context.
- Sanitizes all JSON payloads (`before_data`, `after_data`, `metadata`).
- Uses `AuditEvent.all_objects.create(...)` to guarantee platform events (`institution_id = None`) can be safely created without tenant deny-by-default interference.

### `get_audit_trail(institution_id: int | str, ...) -> QuerySet[AuditEvent]`
Retrieves chronological audit events strictly scoped to an institution with optional filters:
- `action_code`: Filter by dot-notated event code.
- `entity_type`: Filter by entity model name.
- `entity_id`: Filter by specific target ID.
- `actor_user_id`: Filter by actor user ID.
- `source`: Filter by origin (`API`, `JOB`, `SYSTEM`).
- `start_date` / `end_date`: Filter by timestamp range.
- `request_id`: Filter by correlation ID.

---

## 6. REST API Endpoint

### `GET /api/v1/institutions/<institution_id>/audit-logs/`

- **Authorization:** `IsAuthenticated` + `HasInstitutionPermission` with `PermissionKey.AUDIT_VIEW`.
- **Query Parameters:**
  - `action_code`: string (optional)
  - `entity_type`: string (optional)
  - `entity_id`: string (optional)
  - `actor_user_id`: integer (optional)
  - `source`: `API` | `JOB` | `SYSTEM` (optional)
  - `start_date`: ISO 8601 datetime (optional)
  - `end_date`: ISO 8601 datetime (optional)
  - `request_id`: string (optional)
  - `limit`: integer (optional, max 100)
  - `offset`: integer (optional)

#### Response (200 OK)
```json
[
  {
    "id": "e229adba-4b2a-434f-9e79-58b68aa4a067",
    "institution_id": 1,
    "actor_user_id": 12,
    "actor_membership_id": 45,
    "actor_label": "Head Teacher (+8801711000001)",
    "action_code": "leave.student.override",
    "entity_type": "leave_request",
    "entity_id": "c138f2a5-48b6-4554-9426-a0e28f322301",
    "occurred_at": "2026-11-15T07:15:00.000000Z",
    "request_id": "b73528b9-52d3-4a11-8e34-58a3628fa144",
    "source": "API",
    "ip_address": "103.145.12.5",
    "user_agent": "Mozilla/5.0 ...",
    "before_data": {},
    "after_data": {
      "student_id": 99,
      "status": "APPROVED"
    },
    "metadata": {
      "reason": "Head Teacher medical override"
    }
  }
]
```

#### Access Control Behavior
| Role | Institution Scope | Result |
| :--- | :--- | :--- |
| `HEAD_TEACHER` | Own School | `200 OK` |
| `COACHING_DIRECTOR` | Own Coaching Center | `200 OK` |
| `AUTHORIZED_STAFF` | Own School | `200 OK` |
| `TEACHER` | Any Institution | `403 Forbidden` |
| `STUDENT` | Any Institution | `403 Forbidden` |
| Any Role | Other Institution | `403 Forbidden` |
| Anonymous | Any | `401 Unauthorized` |

---

## 7. Open Policy Documentation (OQ-PERM-007, SEC-OQ-010, DB-OQ-019)

As mandated by D06 Section 16, D08 Section 9, and D11 Risk Register:
- **Audit Retention Duration:** The retention period for audit logs is an **OPEN** policy decision.
- **Decision Deferred:** In Release One, no automated purging, table truncation, or deletion background tasks are implemented. All audit records remain strictly append-only.
- **Future Policy Gate:** When regulatory, legal, or storage constraints require a retention horizon (e.g. 1 year, 3 years, 7 years), an approved ADR and dedicated migration/retention worker must be established.

---

## 8. Release One Event Catalogue (M5.20, OCE-56)

The cross-module catalogue lives in `backend/apps/common/audit/catalogue.py` as
documentation-as-code. It does not create a second audit store; every entry is
persisted through `record_audit_event`.

### 8.1 Modules and coverage

| Module | Representative actions |
| :--- | :--- |
| `identity` | `auth.login.*`, `auth.token.*`, `auth.sessions.all_revoked`, `authz.permission_denied`, `otp.*`, `user.*`, `membership.*` |
| `academic` | `academic_year.*`, `academic_class.*`, `holiday.created`, `enrollment.*` |
| `students` | `student.create/update/archive/imported`, `guardian.*`, `student_guardian.*` |
| `teachers` | `teacher.create/update/deactivate/reactivate/imported`, `teacher.subject.*`, `subject.*` |
| `attendance` | `attendance.bulk_recorded`, `attendance.corrected`, `attendance.period.*` |
| `exams_results` | `exam_type.*`, `exam.created/updated/marks_saved/submitted/approved/rejected`, `result.published` |
| `leave` | `leave.submitted/approved/rejected/withdrawn` (overrides are recorded as a decision with `is_override`) |
| `notes_documents` | `note.*`, `student_document.*`, `file.*` |
| `feedback_observations` | `feedback.submitted/moderated`, `observation.created/responded` |
| `timetable` | `timetable.created/updated/deleted` |
| `subscriptions` | `subscription.plan.*`, `subscription.entitlement.updated`, `subscription.assignment.*` |
| `reports` | `report.monthly_viewed` |
| `communications` | `sms.*`, `notification.*`, `task.dead_letter`, `task.retried` |

### 8.2 Payload and privacy contract

- Every event carries institution (or explicit platform scope), actor user and
  membership when available, action code, entity type/id, timestamp, request id,
  source, and sanitized `before_data` / `after_data` / `metadata`.
- `record_audit_event` recursively redacts credential keys (PIN, OTP, password,
  token, secret, authorization, cookies, keys) before persistence.
- Restricted document access records `student_document.viewed` with
  `metadata.access` set to `metadata` or `download`. Filenames, descriptions,
  storage keys and file bytes are never included.
- SMS and notification events carry delivery status and counts, not message
  bodies or provider credentials.
- The catalogue marks envelope-level sensitive modules so future readers and
  tests can preserve the same minimization rules.

### 8.3 Immutability and access

Immutability, tenant isolation and `AUDIT_VIEW` authorization are unchanged from
sections 3-6. Audit access itself is not separately audited in Release One;
that would require a new policy decision.

### 8.4 Retention and unresolved questions

- **Retention duration remains OPEN** (OQ-PERM-007, SEC-OQ-010, DB-OQ-019).
  No automatic purge or truncation is implemented.
- **Reserved helper events:** `leave.student.override`,
  `student_document.deleted`, and `authz.permission_denied` helpers remain
  catalogued for compatibility. Active leave overrides are recorded as
  `leave.approved`/`leave.rejected` with `is_override`; active document
  deletions use `student_document.delete`.
- **Open questions:** whether document list views should be audited, whether
  audit-log reads should themselves emit events, and whether platform-level
  identity events need a separate query surface. These require owner approval.
- **AI usage:** only the development preview endpoint exists today. Production
  AI tool usage is not catalogued until OCE-54 selects a provider and an
  approved usage policy.
