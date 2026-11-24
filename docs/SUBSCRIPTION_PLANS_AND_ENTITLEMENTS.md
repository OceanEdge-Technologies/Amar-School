# Subscription Plans and Institution Entitlements (M5.14 / OCE-50)

**Document ID:** DOC-M5.14-SUBSCRIPTIONS
**Milestone:** Milestone 5 — Core Features (M5.14)
**Issue:** [OCE-50](https://linear.app/oceanedge/issue/OCE-50/m514-subscription-plans-and-institution-entitlements)
**Associated decisions:** D04, D05 §10, D06 §11, D07 §4.12, D11 (OQ-013–018), DEC-04, DEC-09, PRD Addendum v1.1, **D55–D66 (approved 2026-11-19)**
**Status:** **Specification approved. Implementation not yet authorised.**

---

## 1. Scope and non-goals

### 1.1 In scope

1. Data-managed plan catalogue, entitlements and institution plan assignments (D06 §11, PLAN-001/002).
2. Owner-only backend controls for plans, student limits, entitlement flags and manual assignments (DEC-09, Addendum A.3).
3. Student-limit enforcement at approved lifecycle points (D56, D57, D62).
4. Reusable server-side entitlement-check interfaces for M5.18 AI tools (OCE-54) and M5.19 communications (OCE-55).
5. A read endpoint that reports an institution's plan, entitlements and student usage to its members.
6. Audit coverage for every owner change (BR-PL-008).

### 1.2 Out of scope

- Payment gateways, invoices, receipts, renewals, automated billing or a billing period (DEC-09, PLAN-011).
- Automatic plan expiry, lapse, grace periods or downgrade automation (D57).
- Per-plan storage or upload limits (D59).
- General platform administration: user management, cross-tenant data access, provider configuration (Addendum A.3).
- An owner UI. OCE-50 delivers backend controls only (D07 §4.12, §7).
- Frontend rewiring beyond flipping the `/subscriptions/entitlements/` endpoint registry entry after merge.

### 1.3 Source precedence

1. Owner-approved decisions **D55–D66** (this document, Decision Register).
2. DEC-09 / OCE-14 and DEC-04 / OCE-8 (approved business decisions).
3. PRD Addendum v1.1 rule IDs (PLAN-001…011, FR-032…049) — **document is marked Draft in Linear**; see §12.1.
4. D05 §10 (business rules), D06 §11 (schema), D07 §4.12 (API surface), D04 §9 (entitlements vs permissions).
5. D11 OQ-013…OQ-018 — resolved only where D55–D66 say so.

---

## 2. Approved decisions (D55–D66)

| ID | Decision | Resolves |
| -- | -- | -- |
| D55 | Coaching Center student limit remains **unset**. It is stored as "not configured", never as "unlimited". Premium alone is "unlimited". | OQ-013 (deferred, not guessed) |
| D56 | Basic = **200** and Standard = **500** are **hard caps**, enforced at student creation. | OQ-014 |
| D57 | At/over the cap, student creation is **blocked with 409**; no deletion, archiving or mutation of existing records. A downgrade never deletes or blocks reads; no automatic lapse. | OQ-015 |
| D58 | Owner authority = Django **superuser or staff** using the existing `plan.manage` capability. No separate owner login in Release One. Owner routes are isolated from institution roles and ignore tenant headers. | OQ-016 |
| D59 | **No per-plan storage or upload limits** in Release One. Storage rules stay flat. | OQ-017 |
| D60 | Backend denies premium-only AI operations with `403 ENTITLEMENT_REQUIRED` including the required entitlement code; UI presentation is a frontend follow-up. | OQ-018 (backend half) |
| D61 | `GET /subscriptions/entitlements/` is readable by **any active member** of that institution (needed for feature gating), read-only. | New |
| D62 | Student count = non-archived profiles with status **ACTIVE, INACTIVE or SUSPENDED**; `Enrollment` is never counted. | OQ-015 count definition |
| D63 | `unlimited_students` boolean distinguishes **unlimited** (Premium) from **unset** (Coaching Center); `NULL` alone is never treated as unlimited. | D06 §11.1 warning |
| D64 | Assignments are **ACTIVE/SUPERSEDED**, take effect **immediately**, one active per institution, history preserved. | DB-OQ-015 |
| D65 | Plans are edited **in place**; `code` immutable; no versioning; edits affect assigned institutions and are audited; in-use plans cannot be deactivated. | D02 WF-009 |
| D66 | **Mandatory entitlements are enforced server-side**: result SMS, monthly report, push and email always on; absence SMS and AI only on Premium. Warnings are not sufficient. | R4 / PLAN-003/004/006/007/008 |

---

## 3. Data model

Platform-level tables live in a new app `apps.subscriptions`. They are deliberately **not** `TenantScopedModel` subclasses: plans and assignments are owner-managed, and assignment rows must be queryable without tenant context.

### 3.1 `subscription_plans` (`Plan`)

| Field | Type | Notes |
| -- | -- | -- |
| `id` | UUID PK | D06 §11.1 |
| `code` | Slug, unique | `BASIC`, `STANDARD`, `PREMIUM`, `COACHING_CENTER` (kept stable for `/auth/me/permissions/`) |
| `name` | Char(120) | "School Basic", "School Standard", "School Premium", "Coaching Center" |
| `institution_type` | Char(30) | `SCHOOL` or `COACHING_CENTER`; validated on assignment |
| `price_amount` | Decimal(12,2) | BDT only; **no billing period field** (unspecified) |
| `currency_code` | Char(3) | default `BDT` |
| `student_limit` | PositiveInteger, null | The cap when capped |
| `unlimited_students` | Boolean | **Refinement to D06**: distinguishes "unlimited" from "not configured" |
| `is_active` | Boolean | Inactive plans cannot be newly assigned |
| `created_at`, `updated_at` | timestamps | |

**Limit representation (D63 — satisfies D06's warning that `NULL` must not silently mean unlimited):**

| State | `student_limit` | `unlimited_students` | Behaviour |
| -- | -- | -- | -- |
| Capped (Basic/Standard) | 200 / 500 | `False` | Enforce |
| Unlimited (Premium) | `NULL` | `True` | Never block |
| Unset (Coaching Center) | `NULL` | `False` | Report "not configured"; **no enforcement** (D55) |

Constraints: `CHECK (student_limit IS NULL OR unlimited_students = FALSE)`; `CHECK (price_amount >= 0)`.

`code` is immutable after creation (it is a stable contract value); `name`, price, limit state and `is_active` are editable. Edits apply in place to every institution already assigned to the plan — there is no plan versioning in Release One (D65).

### 3.2 `entitlements` (`Entitlement`)

| Field | Type | Notes |
| -- | -- | -- |
| `id` | UUID PK | |
| `code` | Char(100), unique | One of the six codes below |
| `name` | Char(120) | Display label |
| `description` | Text, null | |
| `value_type` | Char(20) | `BOOLEAN` for all Release One entitlements |

Codes (unchanged from `PlanEntitlement`): `result_sms`, `monthly_attendance_report`, `immediate_absence_sms`, `ai_tools`, `push_notifications`, `email_notifications`.

### 3.3 `plan_entitlements` (`PlanEntitlement`)

| Field | Type | Notes |
| -- | -- | -- |
| `id` | UUID PK | |
| `plan` | FK `subscription_plans`, PROTECT | |
| `entitlement` | FK `entitlements`, PROTECT | |
| `enabled` | Boolean | Owner-editable |
| `config_value` | JSON, null | Reserved; unused in Release One |
| unique | `(plan, entitlement)` | D06 §11.2 |

### 3.4 `institution_plan_assignments` (`InstitutionPlanAssignment`)

| Field | Type | Notes |
| -- | -- | -- |
| `id` | UUID PK | |
| `institution` | FK `institutions.Institution` | Tenant-owned record |
| `plan` | FK `subscription_plans`, PROTECT | |
| `assigned_by_owner` | FK `users.User`, null | Null for backfill/system |
| `effective_from` | DateTime | Set to assignment time (D57: immediate effect) |
| `effective_to` | DateTime, null | Set when superseded |
| `status` | Char(20) | `ACTIVE` or `SUPERSEDED` only |
| `assignment_note` | Text | Optional |
| `created_at`, `updated_at` | timestamps | |

- Partial unique index: one `ACTIVE` assignment per institution.
- Index `(institution, status, effective_from)`.
- History is preserved; a new assignment supersedes the previous row in the same transaction.
- **No** `EXPIRED`/`CANCELED`/grace states until a lapse policy is approved (D57).
- Status values and immediate effect are fixed by D64.

---

## 4. Seed data (exact DEC-09 / D06 §11.4 values)

| Code | Name | Type | Price (BDT) | Student limit | Result SMS | Monthly report | Absence SMS | AI | Push | Email |
| -- | -- | -- | -- | -- | -- | -- | -- | -- | -- | -- |
| `BASIC` | School Basic | SCHOOL | 2,000 | 200 (hard) | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| `STANDARD` | School Standard | SCHOOL | 5,000 | 500 (hard) | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| `PREMIUM` | School Premium | SCHOOL | 15,000 | unlimited | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `COACHING_CENTER` | Coaching Center | COACHING_CENTER | 1,200 | **unset** | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |

Rules encoded by the seed:

- Result SMS, monthly attendance report, push and email are enabled on **every** plan (PLAN-003/004/008) and are **mandatory** (D66).
- Immediate absence SMS and AI tools are **Premium-only** (PLAN-006/007) and cannot be enabled on any other plan (D66).
- No plan receives per-student daily attendance SMS (PLAN-005) — there is no such entitlement code.
- Prices are amounts only; no period label is stored or displayed (Addendum A.2, D05 §10.1).

**Server-side entitlement constraints (D66):**

| Code | Rule on create/update |
| -- | -- |
| `result_sms`, `monthly_attendance_report`, `push_notifications`, `email_notifications` | Must be `enabled = true` on every plan. Disabling → `409 MANDATORY_ENTITLEMENT` |
| `immediate_absence_sms`, `ai_tools` | May be enabled only on `PREMIUM`. Enabling elsewhere → `409 PLAN_CONSTRAINT_VIOLATION`; disabling on Premium is allowed |
| any unknown code | Rejected → `400 UNKNOWN_ENTITLEMENT` |

These rules are validated in the service layer for both plan creation and entitlement updates; the owner cannot configure a plan that violates product constraints.

---

## 5. Migration and backfill

**Migration 1 — schema:** create the four tables, constraints and indexes. Register `apps.subscriptions` in `LOCAL_APPS`.

**Migration 2 — seed + backfill (data migration, reversible):**

1. Create the six `entitlements` rows.
2. Create the four plans and their `plan_entitlements` rows exactly as §4.
3. For each existing institution, create one `ACTIVE` assignment:
   - Read legacy `institution.settings["plan"]` (default `BASIC`), upper-cased.
   - Map by institution type: `SCHOOL` → `BASIC` / `STANDARD` / `PREMIUM`; `COACHING_CENTER` → `COACHING_CENTER`; unknown or missing → `BASIC` for schools, `COACHING_CENTER` for coaching centers.
   - `effective_from = migration time`, `assigned_by_owner = NULL`, note `"Backfilled from institution.settings.plan"`.
4. **Do not delete or rewrite** `institution.settings`; it stays as a rollback fallback.
5. Reverse migration deletes assignments, plans and entitlements; legacy settings remain intact.

**Post-migration compatibility:** existing `PLAN_ENTITLEMENTS` constants stop being the source of truth but remain as a final fallback for institutions with no assignment (e.g. created between migration and resolver deployment). A follow-up cleanup removes them once the resolver is verified.

**CI:** `python manage.py makemigrations --check --dry-run` must stay clean.

---

## 6. Entitlement resolution

### 6.1 Resolution order (server-side only)

1. Active `InstitutionPlanAssignment` → `plan_entitlements.enabled=True` codes.
2. Else legacy `institution.settings["entitlements"]` explicit list (compatibility).
3. Else legacy `institution.settings["plan"]` via the constant registry.
4. Else Basic defaults.

Mandatory codes (D66) are unioned into every result, so no source can produce a plan without result SMS, monthly reports, push and email. Premium-only codes are validated at write time; resolution never grants them from legacy settings on a non-Premium plan.

### 6.2 Interface contract (must stay stable)

- `get_institution_plan(institution) -> str` — returns the plan code (`BASIC`, `PREMIUM`, …), never `None`.
- `get_institution_entitlements(institution) -> set[str]`.
- `has_plan_entitlement(institution, code) -> bool`.
- New: `get_subscription_snapshot(institution)` returning plan metadata + limits + usage for the read API.
- `PERMISSION_ENTITLEMENT_REQUIREMENTS` continues to map `ai.tools.use` → `ai_tools`; `has_institution_permission` keeps enforcing it before role grants.
- Mandatory entitlements (D66) always resolve to `true`; a missing row is a configuration error surfaced in tests, not a silent downgrade.
- M5.18 and M5.19 call these helpers only. **No plan-name comparisons anywhere in feature modules.**

### 6.3 Caching

- Per-request memoisation on the institution instance (assignment id + enabled codes). No cross-request cache in OCE-50 to avoid invalidation bugs.
- Owner writes inside a request evict the local memo.
- A Redis-backed cache is a future optimisation, not part of this issue.

---

## 7. Student limits

### 7.1 Counting definition (D62, approved)

Inspection of `StudentProfile` (`backend/apps/students/models.py`) shows six statuses plus an independent `is_archived` flag. D05 §10.3 and D02 WF-012 left the count definition open; **D62 approves the rule below** and unblocks enforcement.

**Approved count:** rows in the institution where `is_archived = False` **and** `status ∈ {ACTIVE, INACTIVE, SUSPENDED}`.

| Status | Counts? | Rationale (proposal) |
| -- | -- | -- |
| `ACTIVE` | Yes | Currently enrolled |
| `INACTIVE` | Yes | Still on the roster; reactivation is expected |
| `SUSPENDED` | Yes | Seat retained pending resolution |
| `GRADUATED` | No | Completed; no longer occupies a seat |
| `WITHDRAWN` | No | Left the institution |
| `ARCHIVED` (`is_archived=True`) | No | Completed/left; records preserved |

- `Enrollment` rows are **never** used for counting; they are historical academic records.
- Archiving therefore frees a seat without deleting history — consistent with DEC-05.
- D62 replaces the open question in D05 §10.3 for Release One; no status may be added to the count without a new decision.

### 7.2 Enforcement points

| Point | Behaviour |
| -- | -- |
| `StudentService.create_student` | Check before write; `409 STUDENT_LIMIT_REACHED` |
| Future student reactivation/unarchive | Same check (no such transition exists today) |
| Future CSV import (OCE-51) | Same helper per row; partial-import policy is OCE-51's decision |
| Archive / withdraw / graduate | Never blocked; may free capacity |

### 7.3 Behaviour at and after the limit (D56/D57)

- `count >= limit` → reject **new** student creation with `409 STUDENT_LIMIT_REACHED` and `details: {limit, current_count, plan}`.
- Unlimited or unset limit → never block.
- Plan downgrade below current usage → existing records untouched; reads and updates continue; only new creation is blocked until usage falls below the cap.
- No automatic plan lapse: assignments stay `ACTIVE` until the owner supersedes them. No deletion, no read lockout, no history loss.
- Coaching Center stays unset → no enforcement until the owner configures a limit (D55).

### 7.4 Concurrency

- `transaction.atomic()` + `select_for_update()` on the institution's `ACTIVE` assignment row (fallback: the institution row) before counting.
- The row lock serialises creates per institution; the partial unique index guarantees a single lock target.
- Count query uses the index `(institution, is_archived, status)`.
- Tests must include two concurrent creates at `limit-1`.

---

## 8. API contract

All routes under `/api/v1`, UUID identifiers, existing `{count, results}` pagination.

### 8.1 Owner (platform) routes — `plan.manage` only

| Method | Path | Purpose |
| -- | -- | -- |
| GET / POST | `/platform/plans/` | List / create plans |
| GET / PATCH | `/platform/plans/{id}/` | Read / update plan (name, price, limit state, active) |
| PUT | `/platform/plans/{id}/entitlements/` | Replace entitlement flags |
| GET | `/platform/institutions/` | Search institutions with current assignment |
| GET / POST | `/platform/institutions/{id}/plan-assignments/` | Assignment history / assign a plan |

Notes:

- Paths follow D07 §4.12; trailing slashes follow repository convention.
- No `X-Institution-ID` requirement; a supplied header is ignored, never used for authorization.
- Plan assignment validates `plan.institution_type == institution.institution_type` (D07 §7).
- Creating an assignment supersedes the previous `ACTIVE` row atomically (D64).
- A plan with `ACTIVE` assignments cannot be deactivated until those institutions are reassigned (D65).
- Entitlement updates enforce D66: mandatory codes cannot be disabled, Premium-only codes cannot be enabled on other plans.
- Entitlement and plan edits take effect on the next request; there is no draft/publish workflow (D65).
- Owner routes are not mirrored under `/institutions/{id}/…`; they are not institution features.

### 8.2 Institution route

| Method | Path | Auth |
| -- | -- | -- |
| GET | `/subscriptions/entitlements/` | Authenticated + active membership in the resolved tenant (D61) |

Response (shape fixed for the frontend registry):

```json
{
  "institution_id": 1,
  "plan": {
    "code": "BASIC",
    "name": "School Basic",
    "price_amount": "2000.00",
    "currency_code": "BDT",
    "student_limit": 200,
    "unlimited_students": false
  },
  "entitlements": {
    "result_sms": true,
    "monthly_attendance_report": true,
    "immediate_absence_sms": false,
    "ai_tools": false,
    "push_notifications": true,
    "email_notifications": true
  },
  "usage": { "student_count": 147, "student_limit": 200 },
  "assignment": { "effective_from": "2026-11-19T00:00:00Z" }
}
```

- `student_limit: null` + `unlimited_students: false` = "not configured" (Coaching Center).
- `student_limit: null` + `unlimited_students: true` = unlimited (Premium).
- An optional institution-scoped mirror `/institutions/{id}/subscriptions/entitlements/` is **not** required by D07 and is deferred to avoid scope creep.

### 8.3 Error contract

Consistent envelope: `{"error": {"code", "message", "details"}}`.

| Status | Code | When |
| -- | -- | -- |
| 400 | `VALIDATION_ERROR` | Bad payload, invalid limit state, incompatible institution type |
| 401 | `UNAUTHENTICATED` | No valid credentials |
| 403 | `OWNER_ONLY` | Non-superuser/staff calls `/platform/…` |
| 403 | `TENANT_ACCESS_DENIED` | No active membership for the tenant |
| 403 | `ENTITLEMENT_REQUIRED` | Feature needs an entitlement the plan lacks; `details.required_entitlement` |
| 404 | `PLAN_NOT_FOUND` / `ASSIGNMENT_NOT_FOUND` | Unknown or non-existent id |
| 409 | `STUDENT_LIMIT_REACHED` | Count at/over the hard cap |
| 409 | `ACTIVE_ASSIGNMENT_CONFLICT` | Concurrent assignment race |
| 409 | `MANDATORY_ENTITLEMENT` | Attempt to disable a mandatory entitlement (D66) |
| 409 | `PLAN_CONSTRAINT_VIOLATION` | Premium-only entitlement on a non-Premium plan (D66) |
| 400 | `UNKNOWN_ENTITLEMENT` | Unknown entitlement code |
| 429 | `RATE_LIMITED` | Existing platform throttle |

---

## 9. Permissions

| Capability | Rule |
| -- | -- |
| `plan.manage` | `is_superuser` or `is_staff` only; evaluated **before** tenant resolution; never granted to institution roles (AUTHZ-010) |
| Owner API | Requires `plan.manage`; institution membership is irrelevant and cannot elevate |
| `/subscriptions/entitlements/` | Any authenticated user with an active membership in the resolved tenant, any role; read-only (D61) |
| Entitlement-gated operations | Existing two-dimensional check: role permission **and** plan entitlement |
| Owner entitlement edits | Server-side product constraints (D66) are enforced regardless of who calls the API |
| Client-supplied plan | Never trusted (BR-PL-007) |

No new institution permission key is introduced by OCE-50; `subscription.view` is deliberately not created because D61 makes the read endpoint member-wide.

---

## 10. Audit events

Emitted through `apps.common.audit.services.record_audit_event` (sanitised, append-only).

| `action_code` | `entity_type` | `institution_id` | Payload |
| -- | -- | -- | -- |
| `subscription.plan.created` | `subscription_plan` | null | after: code, name, price, limit state, entitlements |
| `subscription.plan.updated` | `subscription_plan` | null | before/after diff of name, price, limit state, active |
| `subscription.entitlement.updated` | `plan_entitlement` | null | plan code, entitlement code, before/after `enabled` |
| `subscription.assignment.created` | `institution_plan_assignment` | target institution | plan code, effective_from, note |
| `subscription.assignment.superseded` | `institution_plan_assignment` | target institution | previous/next assignment ids, plan codes |

- Platform events keep `institution_id = NULL`; assignment events target the institution.
- `assigned_by_owner` is recorded in `actor_user`; the actor label is always present.
- No phone, PIN, OTP or credential value is ever part of a subscription payload.
- Student-limit rejections are **not** audited by default (they are not owner changes); they are returned as errors and counted by existing request logging.

---

## 11. Tests

| Area | Cases |
| -- | -- |
| Seed | 4 plans, exact prices, entitlement matrix, Coaching limit unset, Premium unlimited |
| Model | Limit-state check constraints (`unlimited_students`), one active assignment, history preserved |
| Backfill | Legacy `settings["plan"]` mappings for schools and coaching centers; no settings mutation |
| Resolver | DB-first, settings fallback, default Basic, stable signatures, PERM-T015 regression, mandatory codes always true |
| Owner API | Superuser/staff allowed; Head Teacher/Coaching Director/Teacher/Student denied; header cannot elevate |
| Entitlement constraints | Disabling a mandatory code → `409 MANDATORY_ENTITLEMENT`; enabling a Premium-only code on Basic/Standard/Coaching → `409 PLAN_CONSTRAINT_VIOLATION`; disabling on Premium allowed; unknown code → `400 UNKNOWN_ENTITLEMENT` |
| Institutions API | Search/pagination; assignment validation by institution type; supersede behaviour; in-use plan deactivation rejected |
| Read API | Any member allowed; non-member and suspended institution denied; response shape |
| Counting | ACTIVE/INACTIVE/SUSPENDED counted; GRADUATED/WITHDRAWN/ARCHIVED excluded; `Enrollment` ignored |
| Student limits | Below/at/over, unlimited, unset (no block), override, archive frees a seat, downgrade keeps records |
| Concurrency | Two parallel creates at `limit-1` → exactly one succeeds |
| Audit | Each owner action emits the expected code and sanitised payload |
| Regression | `/auth/me/permissions/` keeps `plan` and `entitlements` shape |
| Frontend | `SUBSCRIPTION_ENTITLEMENTS` moves to `VERIFIED_AVAILABLE` after merge |

Gates: Ruff check/format, `makemigrations --check`, backend coverage ≥ 85%, existing suite green.

---

## 12. Conflicts and open items

### 12.1 PRD Addendum v1.1 availability

- **Found:** Linear document `PRD Addendum v1.1 — Approved Changes Only` (id `0b13eaa3-…`), created 2026-11-13, revision note exactly matches OCE-50 scope.
- **But its status field is `Draft`, and it is not present in the repository.** Its PLAN/FR/OQ IDs are treated as approved business intent, consistent with DEC-09 and the Decision Register, but the document's own open-question list still shows OQ-013…018 as open. D55–D66 record the resolutions; the Addendum itself is **not edited** by OCE-50.

### 12.2 Unresolved conflicts

| # | Conflict | Impact | Disposition |
| -- | -- | -- | -- |
| C1 | `NULL` limit semantics (D06 §11.1) | Coaching "unset" vs Premium "unlimited" | **Resolved by D63** — explicit `unlimited_students` boolean |
| C2 | Counting definition (D05 §10.3, D02 WF-012) | Enforcement AC | **Resolved by D62** — ACTIVE/INACTIVE/SUSPENDED, non-archived |
| C3 | Assignment status/effective dates (D06 DB-OQ-015, D02 WF-010) | History model | **Resolved by D64** — ACTIVE/SUPERSEDED, immediate effect |
| C4 | D05/D06/D07/D11 still list OQ-013–018 as open | Documentation drift | D55–D66 are authoritative; upstream docs not rewritten |
| C5 | Billing period unspecified | Price display | No period field or label; never render "monthly" |
| C6 | Owner UI and owner auth UI unresolved | D07 marks routes blocked | D58 resolves backend identity; owner UI stays out of scope |
| C7 | "Owner controls per-plan SMS rules" (DEC-09) vs product minimums (PLAN-003/004/008) | Owner toggles could violate product rules | **Resolved by D66** — mandatory codes enforced server-side, no warning-only path |
| C8 | Plan versioning and edit impact (D02 WF-009) | Edits affect assigned institutions immediately | **Resolved by D65** — in-place edits, no versioning, audited |

### 12.3 Blockers

- **None.** D62 and R1–R4 are approved and recorded as D62–D66.
- Only C4–C6 remain as documented upstream/delivery drift; none blocks OCE-50 implementation.
- Implementation has **not** been authorised yet; this document awaits the owner's final go-ahead.

---

## 13. Acceptance criteria

| # | Given / When / Then | Maps to |
| -- | -- | -- |
| AC-1 | Seed migration creates four plans with the exact DEC-09 prices and entitlement matrix; Coaching Center has no limit and Premium is unlimited. | OCE-50 "plans represented accurately" |
| AC-2 | Only superusers/staff can create/update plans, change entitlements, or assign plans; Head Teacher, Coaching Director, Teacher and Student receive 403. | "owner-only controls enforced server-side" |
| AC-3 | A client-supplied plan name, entitlement flag or `X-Institution-ID` cannot change authorization outcomes. | BR-PL-007, AUTHZ-010 |
| AC-4 | An institution at its hard cap cannot create a student (`409`); the count follows D62; existing records are neither deleted nor archived; a downgrade leaves all records readable. | D56, D57, D62 |
| AC-5 | Changing a plan's entitlement or limit requires no code deployment and takes effect on the next request. | PLAN-002/009, BR-PL-001 |
| AC-6 | AI and SMS modules call a shared entitlement helper; no plan-name comparison exists outside `apps.subscriptions`/`permissions`. | "reusable and configurable" |
| AC-7 | Premium-only AI calls from Basic/Standard return `403 ENTITLEMENT_REQUIRED` with the required code. | D60, PERM-T015 |
| AC-8 | Every owner change emits the audit code in §10 with before/after data and no sensitive values. | BR-PL-008 |
| AC-9 | `GET /subscriptions/entitlements/` returns the documented shape for any active member and denies non-members. | D61 |
| AC-10 | Open decisions are not invented: Coaching limit is reported unset, no billing period is exposed, no lapse automation exists. | OCE-50 "do not guess" |
| AC-11 | Disabling any mandatory entitlement is rejected server-side; enabling a Premium-only entitlement on a non-Premium plan is rejected; disabling it on Premium is allowed. | D66 |
| AC-12 | "Unlimited" and "unset" are distinguishable in storage and API, and only a configured cap blocks creation. | D63 |

---

## 14. Definition of done

1. D55–D66 recorded in the Decision Register (done).
2. Schema + seed/backfill migrations merged with no drift.
3. Resolver replaces constants as source of truth; feature modules use helpers only.
4. Owner APIs and institution read API merged with audit coverage.
5. Student-limit enforcement matches D56, D57 and D62.
6. D66 constraints enforced server-side on plan creation and entitlement updates.
7. Full CI green, coverage ≥ 85%, `main` green after merge.
8. `SUBSCRIPTION_ENTITLEMENTS` registry entry promoted to `VERIFIED_AVAILABLE` after merge.

---

## Payments (provider-neutral, DEC-04)

Payment gateways were deferred by DEC-04. The repository now ships a
provider-neutral payment layer with two adapters:

- **mock** — deterministic HMAC callbacks for tests/staging (default).
- **EPS** — Easy Payment System hosted checkout (Merchant API V5): token auth,
  Initialize Payment, and server-side transaction verification.

No real money is moved by automated tests.

### Endpoints

| Method | Path | Access | Purpose |
| :--- | :--- | :--- | :--- |
| POST | `/api/v1/subscriptions/checkout/` | Head Teacher / Coaching Director | Create a `PENDING` transaction and a hosted-checkout session |
| POST | `/api/v1/subscriptions/payments/callback/` | Gateway (signature required) | Verify and apply a payment result |
| GET | `/api/v1/subscriptions/payments/` | Head Teacher / Coaching Director | Payment history for the institution |

### Security properties

- Amount and currency are captured when the transaction is created, so a later
  price change cannot affect an in-flight payment.
- The callback is authenticated with HMAC-SHA256 over the raw body using
  `PAYMENT_WEBHOOK_SECRET`; a missing or wrong signature returns 400.
- Duplicate callbacks are idempotent: a `PAID` transaction returns
  `{"idempotent": true}` and no second plan assignment is created.
- Amount/currency mismatches are rejected and leave the transaction `PENDING`.
- Only a verified `PAID` callback calls `SubscriptionService.assign_plan`.
- Plan/institution type mismatches are rejected at checkout.

### Configuration

```
PAYMENT_GATEWAY=mock
PAYMENT_WEBHOOK_SECRET=<long random value>
PAYMENT_CHECKOUT_BASE_URL=https://payments.local/checkout
```

`PAYMENT_WEBHOOK_SECRET` is empty by default; the checkout endpoint returns 503
until it is configured. Tests set it explicitly.

### Not implemented

- A real gateway adapter (bKash / SSLCommerz / Stripe) and its dashboard,
  credentials and reconciliation rules — owner decision.
- Frontend checkout screens and invoice downloads.
- Refunds, partial payments and tax handling.

The rest of this document (plans, entitlements, assignment history) is unchanged.


---

## EPS adapter (Easy Payment System)

Credentials (server-side only):

```
PAYMENT_GATEWAY=eps
EPS_MERCHANT_ID=...
EPS_STORE_ID=...
EPS_HASH_KEY=...
EPS_USERNAME=...      # EPS portal API user
EPS_PASSWORD=...      # EPS portal API password
APP_BASE_URL=https://<public-origin>
```

Flow:

1. `POST /api/v1/subscriptions/checkout/` →
   - `POST https://pgapi.eps.com.bd/v1/Auth/GetToken` (`x-hash` = base64(HMAC-SHA512(hashKey, userName)))
   - `POST /v1/EPSEngine/InitializeEPS` (Bearer token, `x-hash` over the transaction id)
   - returns `checkout_url` (EPS `RedirectURL`).
2. Browser completes payment at EPS and returns to
   `GET /api/v1/subscriptions/payments/eps/return/?merchantTransactionId=...`.
3. The server calls `GET /v1/EPSEngine/CheckMerchantTransactionStatus` and only
   then marks the transaction `PAID` and assigns the plan. Return parameters are
   never trusted on their own.

Notes:

- `merchantTransactionId` is generated by us and unique per attempt.
- Amount/currency are re-checked against the transaction before activation.
- Duplicate returns are idempotent.
- Tests cover hash generation, initialization, success, failure, amount mismatch,
  disabled gateway and missing credentials (`test_eps_payments.py`).
