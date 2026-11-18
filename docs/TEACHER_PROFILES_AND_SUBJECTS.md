# Teacher Profiles, Subjects, and Teacher-Subject Assignments

**Document ID:** DOC-M5.3-TEACHERS  
**Milestone:** Milestone 5 — Core Features (M5.3 Recovery)  
**Issue:** [OCE-39](https://linear.app/oceanedge/issue/OCE-39/m53-teacher-profiles-subjects-and-institution-assignments)  
**Associated Decisions:** D01, D02, D04, D05, D06, D07, D08, D12, D48, D49, D50, D51, D52, D53, D54  
**Status:** Approved for implementation (owner approval 2026-11-19)

---

## 1. Executive Summary

Milestone 5.3 delivers the teacher domain for Amar School without touching M3 identity, authentication or tenancy:

1. **Tenant-scoped teacher profiles (`apps.teachers`):** `TeacherProfile` extends an existing `InstitutionMembership` with bilingual name, employee code and designation, linked one-to-one per institution (D49).
2. **Institution-scoped subjects (`apps.academic`):** `Subject` provides the subject catalogue each institution owns, with per-institution case-insensitive name uniqueness and conditional code uniqueness (D53).
3. **Teacher-subject specialisations (`apps.teachers`):** `TeacherSubjectAssignment` links a teacher membership to a subject with strict tenant consistency and soft unassignment (D53).
4. **Server-side D04 authorization:** new explicit permission keys gate directory reads, teacher management, subject management and assignment changes (D50).
5. **Structured audit coverage:** teacher, subject and assignment mutations emit append-only audit events with PII-free payloads (D52).
6. **Canonical frontend integration:** `TeachersWorkflow` reads the live directory, creates teachers and assigns subjects; fixture-only subjects and classes are removed (D54).

**Explicitly out of scope:** teacher-to-class/batch assignment, timetable models (OCE-57), teacher CSV import (OCE-52), teacher feedback (OCE-53), leave-derived status (OCE-46), and any change to M3 authentication or tenancy.

---

## 2. Architecture and Data Model

```
                 +---------------------+
                 |     Institution     |
                 +----------+----------+
                            |
        +-------------------+-------------------+
        |                                       |
+-------v-------------+              +----------v----------+
| InstitutionMembership|              |       Subject       |
| - user               |              | - name (CI unique)  |
| - role (TEACHER/HT)  |              | - code (cond. UQ)   |
| - status             |              | - is_active         |
+-------+--------------+              +----------+----------+
        | 1:1 per institution                    |
+-------v-----------------+                     |
|      TeacherProfile     |                     |
| - name_bn / name_en     |                     |
| - employee_code (UQ)    |                     |
| - designation           |                     |
+-------+-----------------+                     |
        |                                       |
        |        +------------------------------+
        +--------> TeacherSubjectAssignment <---+
                 | - teacher_membership (FK)     |
                 | - subject (FK)                |
                 | - is_active / deactivated_at  |
                 | - unique(institution,         |
                 |   membership, subject)        |
                 +-------------------------------+
```

### 2.1 `TeacherProfile` (`teacher_profiles`, `apps.teachers`)

| Field | Type | Rules |
| :--- | :--- | :--- |
| `id` | UUID | Primary key |
| `institution` | FK `institutions.Institution` | Tenant boundary, NOT NULL |
| `membership` | FK `users.InstitutionMembership` | `unique(institution, membership)`; role must be `TEACHER` or `HEAD_TEACHER`; same institution |
| `name_bn` | CharField(255) | Required |
| `name_en` | CharField(255) | Required |
| `employee_code` | CharField(50) | Optional; unique per institution when non-blank |
| `designation` | CharField(100) | Optional; display-only role title |
| `created_at` / `updated_at` | DateTime | Auto |

**Not stored on the profile:** phone number (`user.phone_number`), join date (`membership.joined_at`), active/inactive (`membership.status`), credentials, leave status.

### 2.2 `Subject` (`subjects`, `apps.academic`)

| Field | Type | Rules |
| :--- | :--- | :--- |
| `id` | UUID | Primary key |
| `institution` | FK `institutions.Institution` | Tenant boundary |
| `name` | CharField(120) | Case-insensitively unique per institution |
| `code` | CharField(40) | Optional; unique per institution when non-blank |
| `is_active` | Boolean | Default `True`; deactivation is soft |
| `created_at` / `updated_at` | DateTime | Auto |

### 2.3 `TeacherSubjectAssignment` (`teacher_subject_assignments`, `apps.teachers`)

| Field | Type | Rules |
| :--- | :--- | :--- |
| `id` | UUID | Primary key |
| `institution` | FK `institutions.Institution` | Tenant boundary |
| `teacher_membership` | FK `users.InstitutionMembership` | Must be same institution and an active `TEACHER`/`HEAD_TEACHER` membership |
| `subject` | FK `academic.Subject` | Must be same institution and active |
| `is_active` | Boolean | Default `True` |
| `deactivated_at` | DateTime | Nullable; set on unassign |
| `created_at` / `updated_at` | DateTime | Auto |

`unique(institution, teacher_membership, subject)` prevents duplicate specialisations; unassign/reactivate reuses the row.

### 2.4 Migration impact

- `academic/0002_subject` — creates `subjects` with tenant FK, conditional unique name/code constraints and indexes. Additive only; no change to existing academic tables.
- `teachers/0001_initial` — creates `teacher_profiles` and `teacher_subject_assignments` with tenant FKs, unique constraints and indexes. Additive only.
- No destructive migration, no data backfill, and no change to M3 tables. Existing student, enrollment and membership rows are untouched.

---

## 3. Role Authorization Matrix (D04 / D50)

| Operation | Student | Teacher | Head Teacher | Coaching Director | Authorized Staff |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /teachers/` (directory) | NO | YES | YES | YES | YES |
| `GET /teachers/{id}/` | NO | YES | YES | YES | YES |
| `POST /teachers/` | NO | NO | YES | YES | YES |
| `PATCH /teachers/{id}/` | NO | NO | YES | YES | YES |
| `POST /teachers/{id}/deactivate/` | NO | NO | YES | YES | YES |
| `POST /teachers/{id}/reactivate/` | NO | NO | YES | YES | YES |
| `GET /subjects/` | NO | YES | YES | YES | YES |
| `POST/PATCH /subjects/` | NO | NO | YES | YES | YES |
| `GET/POST/DELETE /teachers/{id}/subjects/` | NO | NO | YES | YES | YES |

Rules:

- Enforced by `HasInstitutionPermission` using `PermissionKey` grants; client-side checks are presentational only.
- Every query is filtered by the active tenant; cross-tenant identifiers return `404`, never data.
- Teachers can read colleagues but cannot mutate any teacher record, including their own.
- Teacher phone changes remain an M3 identity operation (D08/SEC-008) and are not part of this module.

---

## 4. REST API Contract (D54)

All endpoints accept tenant scoping through `X-Institution-ID` or the institution-scoped URL mirror (`/api/v1/institutions/{institution_id}/...`).

### 4.1 Directory / create

`GET /api/v1/teachers/`

| Query | Meaning |
| :--- | :--- |
| `search` | Name (bn/en), phone, employee code |
| `role` | `TEACHER`, `HEAD_TEACHER`, `COACHING_DIRECTOR`, `AUTHORIZED_STAFF` |
| `designation` | Partial, case-insensitive |
| `status` | Membership status: `ACTIVE`, `PENDING`, `SUSPENDED`, `INACTIVE` |
| `subject` | Subject UUID |
| `limit` / `offset` | Bounded pagination (default 50, max 100) |

Response `200`:

```json
{
  "count": 2,
  "results": [
    {
      "membership_id": 12,
      "profile_id": "0f4c...",
      "user_id": 34,
      "name_bn": "নাসরিন সুলতানা",
      "name_en": "Nasrin Sultana",
      "phone_number": "+8801711100003",
      "role": "HEAD_TEACHER",
      "designation": "Assistant Head Teacher",
      "employee_code": "EMP-004",
      "status": "ACTIVE",
      "joined_at": "2019-03-15T00:00:00Z",
      "subjects": [{ "id": "...", "name": "বাংলা ১ম পত্র", "code": "BAN-1" }]
    },
    {
      "membership_id": 18,
      "profile_id": null,
      "user_id": 41,
      "name_bn": "",
      "name_en": "Staff Member",
      "phone_number": "+8801711100009",
      "role": "AUTHORIZED_STAFF",
      "designation": "",
      "employee_code": "",
      "status": "ACTIVE",
      "joined_at": "2026-01-04T00:00:00Z",
      "subjects": []
    }
  ]
}
```

`POST /api/v1/teachers/`

```json
{
  "name_bn": "আহমেদ জিয়া",
  "name_en": "Ahmed Zia",
  "phone_number": "01711000004",
  "role": "TEACHER",
  "employee_code": "EMP-011",
  "designation": "Assistant Teacher (Physics)"
}
```

- `role` accepts `TEACHER` (default) or `HEAD_TEACHER` only.
- `201 Created` returns the profile detail payload.
- `409` when the phone already holds a teaching membership in this institution, or the employee code is taken.
- `400` for missing names, invalid phone, role outside the allowed pair, or a user that is not eligible.

### 4.2 Detail / update

`GET /api/v1/teachers/{id}/` — profile detail (UUID or membership UUID accepted for lookup is **not** supported; `id` is the `TeacherProfile` UUID).

`PATCH /api/v1/teachers/{id}/`

```json
{
  "name_bn": "আহমেদ জিয়া",
  "name_en": "Ahmed Zia",
  "employee_code": "EMP-011",
  "designation": "Senior Assistant Teacher"
}
```

- Only profile fields are mutable. `phone_number`, `role`, `membership`, `institution` and `status` are rejected with `400`.
- `409` on employee-code collision.

### 4.3 Lifecycle

- `POST /api/v1/teachers/{id}/deactivate/` → `membership.status = INACTIVE`, audited; history preserved.
- `POST /api/v1/teachers/{id}/reactivate/` → `membership.status = ACTIVE`, audited.
- Both return the updated detail payload.

### 4.4 Subjects

- `GET /api/v1/subjects/?search=&is_active=` — list, `{count, results}`.
- `POST /api/v1/subjects/` — `{ "name": "পদার্থবিজ্ঞান", "code": "PHY" }` → `201`.
- `GET /api/v1/subjects/{id}/` — detail.
- `PATCH /api/v1/subjects/{id}/` — update name, code, `is_active`.
- `POST /api/v1/subjects/{id}/deactivate/` — soft deactivate.
- `409` on duplicate name (case-insensitive) or code within the institution.

### 4.5 Teacher-subject assignments

- `GET /api/v1/teachers/{id}/subjects/` — active assignments for the teacher.
- `POST /api/v1/teachers/{id}/subjects/` — `{ "subject_id": "..." }`; idempotent for an existing inactive row (reactivates it).
- `DELETE /api/v1/teachers/{id}/subjects/{subject_id}/` — soft unassign.
- `400` when the subject belongs to another institution, is inactive, or the membership role/institution is inconsistent.

### 4.6 Error semantics

| Status | Meaning |
| :--- | :--- |
| 400 | Validation failure (payload, cross-tenant reference, inactive subject, immutable field) |
| 401 | Missing or invalid authentication |
| 403 | Authenticated but lacking the permission key |
| 404 | Unknown resource or resource in another tenant |
| 409 | Duplicate membership, employee code, subject name or subject code |
| 429 | Rate limited by the shared throttling layer |

### 4.7 Frontend integration and UI states

- `frontend/src/lib/api/endpoints.ts`: `TEACHERS_MANAGEMENT` moves from `PENDING_BACKEND_M5` to `VERIFIED_AVAILABLE`; add `TEACHER_DETAIL`, `TEACHER_LIFECYCLE`, `TEACHER_SUBJECTS`, `SUBJECTS_MANAGEMENT` and `SUBJECT_DETAIL` entries under `M5_ACADEMIC` with `linearDependency: OCE-39`.
- `frontend/src/lib/api/teacher-service.ts`: typed `teacherService` covering directory, create, detail, update, deactivate/reactivate, subject list/create/assign/unassign and subject CRUD.
- `TeachersWorkflow`: live directory replaces membership-plus-fixture merging; the Add Teacher dialog posts to the API and assigns selected subjects; the profile drawer shows live designation, employee code, subjects and join date.
- UI states: loading skeleton rows, empty directory message, retry panel on network failure, inline field errors for duplicate phone/employee code, disabled submit while a request is in flight, and Bangla/English messages for every error class. No dead controls: any action that cannot be completed is not rendered.
- Accessibility: dialogs keep labelled inputs, focus trapping and keyboard dismissal; tables keep header semantics; status changes are announced through a live region, consistent with M6 sign-off requirements.

---

## 5. Audit Events (D52)

| Action code | Trigger | Payload |
| :--- | :--- | :--- |
| `teacher.create` | `POST /teachers/` | membership_id, role, name_bn, name_en, employee_code, designation |
| `teacher.update` | `PATCH /teachers/{id}/` | before/after profile fields |
| `teacher.deactivate` | deactivate | before/after membership status |
| `teacher.reactivate` | reactivate | before/after membership status |
| `teacher.subject.assign` | assignment create/reactivate | teacher_membership_id, subject_id, assignment_id |
| `teacher.subject.unassign` | assignment delete | teacher_membership_id, subject_id, assignment_id |
| `subject.create` | `POST /subjects/` | name, code, is_active |
| `subject.update` | `PATCH /subjects/{id}/` | before/after name, code, is_active |
| `subject.deactivate` | deactivate | before/after is_active |

No PIN, OTP, token, password hash or phone number may appear in any audit payload. Events are written inside the mutation transaction.

---

## 6. Business Rules and Validations

1. A `TeacherProfile` requires an existing `InstitutionMembership` in the same institution with role `TEACHER` or `HEAD_TEACHER`.
2. `unique(institution, membership)` allows one profile per membership; the same person may hold teacher profiles in multiple institutions through separate memberships.
3. `employee_code` uniqueness is case-sensitive string equality per institution and ignored when blank.
4. Subject names compare case-insensitively per institution; codes compare exactly and are ignored when blank.
5. Assignments validate tenant consistency on every write: membership institution, membership role, membership status, subject institution and subject active state.
6. Deactivation preserves all rows; no teacher, subject or assignment is hard-deleted through the API.
7. Deleting a membership is an M3 operation, not exposed here; cascading database behaviour is unchanged from the existing schema.
8. `designation` is free text and never participates in authorization.
9. Assistant Head Teacher is a designation on a `HEAD_TEACHER` membership (D51); it grants nothing beyond the D04 `HEAD_TEACHER` role.

### 6.1 User stories

- **US-1:** As a Head Teacher or Authorized Staff member, I can open the faculty directory and see every staff member in my institution with their role, designation, subjects and status.
- **US-2:** As a Head Teacher, I can add a teacher by entering bilingual names, phone, designation and optional employee code, and the teacher can sign in later through the existing M3 flow.
- **US-3:** As a Head Teacher, I can record which subjects a teacher specialises in, and unassign a subject without losing history.
- **US-4:** As a Head Teacher, I can deactivate a teacher who has left so access stops while their record remains for audit.
- **US-5:** As a Teacher, I can view the directory and subject list, but I cannot change any teacher or subject record.
- **US-6:** As a School or Coaching Center, my subjects and teachers are isolated from every other institution.

---

## 7. Acceptance Criteria

| # | Given / When / Then |
| :--- | :--- |
| AC-1 | Given a Head Teacher in institution A, when they create a teacher with valid names and a unique phone, then a User, `TEACHER` membership and `TeacherProfile` are created and `teacher.create` is audited. |
| AC-2 | Given a teacher record, when any role PATCHes `phone_number`, `role` or `status`, then the API returns `400` and no identity or lifecycle field changes. |
| AC-3 | Given a Teacher membership, when the user requests the directory, then rows for that institution are returned and no other institution's rows appear. |
| AC-4 | Given a Teacher membership, when the user attempts to create, update or deactivate a teacher, then the API returns `403`. |
| AC-5 | Given a Student membership, when the user requests any teacher or subject endpoint, then the API returns `403`. |
| AC-6 | Given two institutions with the same subject name, when both create it, then both succeed; a duplicate within one institution returns `409`. |
| AC-7 | Given a subject from institution B, when a manager in institution A assigns it, then the API returns `400` and no assignment row is created. |
| AC-8 | Given an assigned subject, when it is unassigned, then `is_active` becomes `False`, `deactivated_at` is set, the audit event is emitted, and the row remains. |
| AC-9 | Given a deactivated teacher, when reactivated, then the membership returns to `ACTIVE` and `teacher.reactivate` is audited. |
| AC-10 | Given any teacher mutation, when the audit payload is inspected, then it contains no phone number, PIN or OTP. |
| AC-11 | Given a foreign teacher UUID, when requested with another tenant header, then the API returns `404`. |
| AC-12 | Given the frontend teacher page, when it loads, then it renders live directory data (no fabricated subjects or classes) and the Add Teacher flow persists through the API. |

---

## 8. Verification Plan and Evidence

| Layer | Command | Result |
| :--- | :--- | :--- |
| Backend lint | `ruff check .`, `ruff format --check .` | Clean, 219 files formatted |
| Migration drift | `manage.py makemigrations --check --dry-run` | No changes detected |
| Backend tests | `pytest --cov` | 709 passed; 3 Celery broker probes require a live Redis and passed in CI; coverage 87.90% (gate 85%) |
| Frontend types | `tsc --noEmit` | No errors |
| Frontend tests | `vitest run` | 379 passed across 31 files |
| Frontend quality | `eslint .`, `prettier --check .` | Clean |
| Frontend build | `next build` | Prerendered all routes including `/teachers` |

Local runs used the repository's testing settings (in-memory SQLite, mocked providers). The three Celery health probes fail only because this workstation has no Redis broker at `127.0.0.1:6379`; the CI workflow provisions Redis broker and cache services, and the same probes passed on the previous merge.

Evidence is also recorded in the OCE-39 pull request.

---

## 9. Deferred Boundaries

- Teacher-to-class/batch assignment and all timetable models → OCE-57 (owner decision 2026-11-19).
- `class_subjects` and `/class-subjects` → OCE-57.
- Teacher CSV import and its column contract → OCE-52.
- Teacher feedback and classroom observations → OCE-53.
- Leave-derived teacher status → OCE-46.
- D07 remains a draft; this document is the verified contract subset for OCE-39.
