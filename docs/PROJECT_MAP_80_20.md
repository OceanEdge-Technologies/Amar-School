# Amar School — Codebase Map & 80/20 Owner's Guide

> Snapshot: commit `538d9bb` ("testing"), 2026-12-01.
> Purpose: after time away, use this file to answer three questions fast —
> **Where does feature X live? Which layer owns this bug? What can I safely ignore?**

---

## 0. TL;DR — if you remember only six things

1. **Two deployable apps.** `backend/` is a Django + DRF modular monolith. `frontend/` is a Next.js 15 App Router client. PostgreSQL 16 + Redis (broker/cache) + Celery complete the stack (`docker-compose.yml`).
2. **One API namespace.** Feature APIs are under `/api/v1/`. Health probes are mirrored at `/health/*` and `/api/v1/health/*`.
3. **Every tenant-owned row is scoped by `institution_id`.** Models inherit `TenantScopedModel`; requests carry the tenant in `X-Institution-ID` (or in the `/institutions/<id>/...` URL variant).
4. **Backend layering is consistent:** URL → View (auth + tenant + permission) → Serializer (shape) → Service (business rules/transactions/audit) → Model (constraints).
5. **Every feature has four touch points:** a Django app, an API route, a frontend service, and a frontend `*-workflow.tsx` component.
6. **Server-side permission truth lives in one file:** `backend/apps/users/permissions.py`. Frontend navigation/guards are UX only; they are not security.

---

## 1. One-page mental model

```text
Browser (Next.js App Router)
  app/(auth)/*                 login / register / OTP / reset PIN
  app/(dashboard)/*            one route per feature, mounted via RouteShell
  components/features/*        the real interactive screens
  lib/api/*                    typed client + one service per domain
  lib/session/*                token restore, role, tenant, permissions
        │
        │  HTTPS + JSON  (Authorization: Bearer … , X-Institution-ID: …)
        ▼
Django URLconf  (config/urls.py → apps/api/urls.py)
        │
        ▼
View (DRF)  ── authentication, tenant, permission, HTTP validation
        │
        ▼
Serializer  ── request/response shape and field validation
        │
        ▼
Service     ── business rules, workflow transitions, transactions, audit
        │
        ▼
Model       ── database constraints and relationships (PostgreSQL)
        │
        ├── Celery tasks ── SMS/email/push, absences, monthly reports, outbox
        └── Shared services ── audit, notifications, storage, cache, rate limit
```

### The domain in ten lines

```text
Institution 1─* InstitutionMembership *─1 User
Institution 1─* AcademicYear 1─* AcademicClass 1─* Section
StudentProfile 1─* Enrollment *─1 AcademicClass / AcademicYear
TeacherProfile 1─* TeacherSubjectAssignment *─1 Subject
Enrollment 1─* AttendanceRecord *─1 AttendancePeriod
Exam 1─* ExamMark *─1 Enrollment
TimetableAssignment = AcademicYear + AcademicClass + Subject + TeacherMembership + Period + Weekday
LeaveApplication 1─* LeaveRecipient / LeaveDecision
Institution 1─* Plan assignment (platform-level Plan/Entitlement)
```

A coaching center uses the **same models** as a school: an `AcademicClass` becomes a “batch” when the institution type is `COACHING_CENTER` (auto-detected in `AcademicClass.save/clean`).

---

## 2. The 10 files to know (80/20)

| # | File | Why it matters |
|---|---|---|
| 1 | `backend/apps/users/permissions.py` | The whole role/permission/entitlement matrix, DRF permission classes, object-scope checks. Most “403” questions end here. |
| 2 | `backend/apps/institutions/models.py` | `Institution`, `TenantScopedModel`, `TenantManager`. Explains automatic tenant filtering. |
| 3 | `backend/apps/institutions/middleware.py` | Resolves `X-Institution-ID`, verifies membership, sets `request.tenant`. |
| 4 | `backend/apps/api/urls.py` | The complete API surface in one screen. |
| 5 | `backend/apps/common/notifications/services.py` | SMS/email/push/in-app delivery, templates, delivery records, audit. |
| 6 | `frontend/src/lib/api/client.ts` | Fetch wrapper: base URL, bearer token, tenant header, refresh, retry, errors. |
| 7 | `frontend/src/lib/api/endpoints.ts` | Typed endpoint registry (path + method + status). |
| 8 | `frontend/src/lib/session/session-context.tsx` | Login, session restore, active role/institution, permissions, route checks. |
| 9 | `frontend/src/config/navigation.ts` | Which role sees which route. Change navigation here first. |
| 10 | `frontend/src/components/features/<feature>-workflow.tsx` | The actual feature UI and its calls into `lib/api/*-service.ts`. |

---

## 3. Backend: app-by-app ownership

All apps live in `backend/apps/`. Standard file convention per app:
`models.py` (schema) · `serializers.py` (API shape) · `services.py` (rules) · `views.py` (HTTP) · `urls.py` (routes) · `tests/`.

| App | Owns / feature | Key models | Start here | Notes |
|---|---|---|---|---|
| `api` | API root, health checks, request IDs, access logging | — | `apps/api/urls.py`, `apps/api/health.py`, `apps/api/middleware.py` | `RequestIDMiddleware` adds `X-Request-ID` to every response. |
| `institutions` | Tenant entity + isolation primitives | `Institution`, `TenantScopedModel`, `TenantManager` | `models.py`, `middleware.py`, `context.py` | Core of multi-tenancy. Read `docs/TENANCY.md`. |
| `users` | Auth, OTP, PIN, users, memberships, guardians, permissions | `User`, `InstitutionMembership`, `OTPChallenge`, `AuthSession`, `Guardian`, `StudentGuardian` | `permissions.py`, `services.py`, `views.py` | Custom HMAC-SHA256 tokens (not PyJWT). Roles: `HEAD_TEACHER`, `COACHING_DIRECTOR`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`. |
| `academic` | Years, classes/batches, sections, holidays, enrollments, subjects | `AcademicYear`, `AcademicClass`, `Section`, `Holiday`, `Enrollment`, `Subject` | `services.py` | Largest domain app. Promotion/bulk promotion live here. |
| `students` | Student profiles, import, archive, contact phone | `StudentProfile` (+ `Enrollment` in academic) | `services.py`, `import_service.py` | Demographics live here; class placement lives in `academic.Enrollment`. |
| `teachers` | Teacher profiles, subject assignment, import, deactivate | `TeacherProfile`, `TeacherSubjectAssignment` | `services.py`, `import_service.py` | Auth identity is `InstitutionMembership`; profile is separate. |
| `attendance` | Periods, daily records, bulk marking, summaries | `AttendancePeriod`, `AttendanceRecord`, `AttendanceEvent` | `services.py` | `AttendanceEvent` is the correction history. |
| `exams` | Exam types, exams, marks, approval, publication, results | `ExamType`, `Exam`, `ExamMark`, `ExamApproval` | `services.py` | Workflow: draft → marks → submit → approve/reject → publish. |
| `leaves` | Student/teacher leave, decisions, history | `LeaveApplication`, `LeaveRecipient`, `LeaveDecision` | `services.py` | Approval gate + audit. |
| `notes` | Class notes / handouts + file download | `Note` | `services.py` | Uses shared storage service for files. |
| `documents` | Restricted student documents + download | `StudentDocument` | `services.py` | Separate from generic stored files; Head Teacher delete gate. |
| `timetables` | Weekly class/subject/teacher/period assignments | `TimetableAssignment` | `services.py` | Reuses `attendance.AttendancePeriod`. Unique slot constraints. |
| `feedback` | Teacher feedback, class observations, moderation, summaries | `TeacherFeedback`, `ClassQualityObservation` | `services.py` | Student feedback + leadership observation flows. |
| `reports` | Read-only analytics aggregation | — (no models) | `services.py` | Summary + monthly attendance; no tables of its own. |
| `subscriptions` | Plans, entitlements, institution plan assignments | `Plan`, `Entitlement`, `PlanEntitlement`, `InstitutionPlanAssignment` | `services.py`, `constants.py` | Platform-owner only for plan management; institution endpoints expose entitlements. |
| `communications` | Guardian SMS orchestration (absence, monthly, results) + per-institution settings | `CommunicationSetting`, `CommunicationDispatch` | `services.py`, `tasks.py`, `handlers.py` | Runs through Celery + shared notification services. No dedicated frontend screen. |
| `common` | Cross-cutting platform services | audit, notifications, storage, cache, outbox, tasks, rate limit, AI, observability | see §7 | Not a feature; the shared toolbox. |

### Backend conventions you can rely on

- **Views are thin.** They resolve tenant, check permission, delegate to a service, and return a response.
- **Services own workflows.** State transitions, cross-model rules, audit events, outbox publishes, and SMS hooks live there.
- **Serializers validate input shape**, not business rules.
- **`all_objects`** is the escape hatch for cross-tenant queries (platform/admin). Normal code must use `objects`.
- **Every tenant-owned model** must define `db_table`, indexes beginning with `institution`, and inherit `TenantScopedModel`.

---

## 4. API layer — how a request actually flows

**Entry points**

- `backend/config/urls.py` — admin, `/health/*`, then `api/v1/`.
- `backend/apps/api/urls.py` — includes each app’s `urls.py` and health endpoints.
- Most tenant feature URLs exist in **two forms**:
  - header-scoped: `/api/v1/students/`
  - path-scoped: `/api/v1/institutions/<institution_id>/students/`

  A few operator endpoints (audit logs, files, SMS, memberships) only expose the path-scoped form; global endpoints (auth, in-app notifications) only expose the unscoped form.

**Middleware order that matters**

1. `RequestIDMiddleware` — `X-Request-ID`, structured logs.
2. `django.contrib.auth` — session auth if any.
3. `TenantMiddleware` — reads `X-Institution-ID`, verifies active membership (or active institution for public calls), binds `request.tenant`, sets the contextvar, clears it in `finally`.

**Inside a view**

```python
permission_classes = [IsAuthenticated, HasInstitutionPermission]
required_permission = PermissionKey.STUDENT_RECORD_VIEW
```

`HasInstitutionPermission` looks up the active membership and the effective permission set for that institution. `required_permission` is optional; if omitted, the view relies on the matrix’s base permissions or custom logic.

**Auth**

- `POST /auth/login/` → access + refresh tokens, user, memberships.
- Short-lived access token, rotating refresh token; refresh tokens are stored hashed in `AuthSession`.
- Token transport: `Authorization: Bearer <token>` (HttpOnly cookie also supported by the auth class).
- `GET /auth/me/`, `GET /auth/me/permissions/`, `GET /me/memberships/`.

**Response/error shape**

- Success payloads are plain JSON; list endpoints are paginated (`count`, `next`, `previous`, `results`).
- Error bodies are **not fully uniform**: tenant middleware returns `{ "error": { "code", "message" } }`, several views return `{ "error": [...] }`, and DRF defaults return `{ "detail": … }` or field-keyed errors. The frontend normalizes all of these in `lib/api/errors.ts`.

**Rate limits** are configured in `config/settings/base.py` (`REST_FRAMEWORK.DEFAULT_THROTTLE_RATES`) and implemented in `apps/common/ratelimit/throttling.py` (login, OTP, uploads, SMS, scoped abuse).

---

## 5. Frontend: route → component → service

| Area / route | Entry file | What it renders | API used |
|---|---|---|---|
| `/` landing | `app/page.tsx` | Marketing/demo page + `FeaturesShowcase` | Fixtures (`sample-academic`, workflows) |
| `/login`, `/register`, `/verify-otp`, `/reset-pin`, `/registration-pending` | `app/(auth)/*` | `components/auth/*` | `auth-service` (real API) |
| `/dashboard` | `app/(dashboard)/dashboard/page.tsx` | `dashboard/dashboard-view.tsx` → six role views | Mostly `fixtures/sample-dashboard`; membership approvals and today’s timetable are live |
| `/students` | `features/students-workflow.tsx` | Student list, add, enroll, promote, import | `student-service` + `academic-service` |
| `/teachers` | `features/teachers-workflow.tsx` | Faculty list, create, subject assignment | `teacher-service` |
| `/classes` | `features/classes-workflow.tsx` | School classes/sections | `academic-service` |
| `/batches` | `features/batches-workflow.tsx` | Coaching batches (same `AcademicClass` model) | `academic-service` |
| `/academic` | `features/academic-workflow.tsx` | Academic years + holidays | `academic-service` |
| `/attendance` | `features/attendance-workflow.tsx` | Daily roster, bulk mark, summary | `attendance-service` + `academic-service` |
| `/leaves` | `features/leaves-workflow.tsx` | Applications, approve/reject | `leave-service` |
| `/exams` | `features/exams-workflow.tsx` | Exams, marks, approval, publish, results | `exam-service` + `academic-service` + `teacher-service` |
| `/notes` | `features/notes-workflow.tsx` | Handouts, upload, download | `note-service` + `academic-service` + `teacher-service` |
| `/documents` | `features/documents-workflow.tsx` | Restricted student documents | `student-document-service` + `student-service` |
| `/timetable` | `features/timetable-workflow.tsx` | Weekly assignments | `timetable-service` + `attendance-service` + `teacher-service` |
| `/feedback` | `features/feedback-workflow.tsx` | Feedback, observations, moderation | `feedback-service` + `teacher-service` |
| `/reports` | `features/reports-workflow.tsx` | Attendance/grade analytics | `report-service` |
| `/settings` | `features/settings-workflow.tsx` | Profile, SMS logs/send, audit logs, plans, AI preview | `notification-service` (SMS/audit/AI), fixtures for profile/plan |
| `/unauthorized` | `app/unauthorized/page.tsx` | Access denied state | — |

### Frontend layers

| Layer | Files | Responsibility |
|---|---|---|
| HTTP core | `lib/api/client.ts`, `errors.ts`, `query.ts`, `token-store.ts`, `types.ts` | Fetch, timeout/retry, bearer token, `X-Institution-ID`, refresh, normalized errors, `useApiQuery`/`useApiMutation`. |
| Domain services | `lib/api/*-service.ts` | One typed wrapper per backend area; no UI logic. |
| Endpoint registry | `lib/api/endpoints.ts` | Paths + method + availability status. |
| Session | `lib/session/session-context.tsx` | Restore session, login/logout, active membership, permissions, institution switching, route access. |
| Navigation | `config/navigation.ts`, `components/layout/*` | Role/institution-aware sidebar, mobile nav, route guard. |
| Feature UI | `components/features/*-workflow.tsx` | Screens, forms, drawers, client-side role affordances, calls to services. |
| Design system | `components/ui/*`, `components/feedback/*`, `app/globals.css`, `lib/tokens/*` | Buttons, tables, dialogs, states, tokens. |
| Localization | `lib/i18n/dictionaries.ts`, `context.tsx`, `formatters.ts` | Bangla-first copy, English fallback, date/number formatting. |
| Fixtures | `fixtures/*` | High-fidelity sample data for demos/tests and some dashboard fallbacks. |

> The frontend has **no global state library**. Session is React context; feature state is local `useState`; data fetching uses the custom query hooks or direct service calls.

---

## 6. Feature ownership matrix — “which code owns feature X?”

| Feature | Frontend screen | Frontend API | Backend app (models / logic) | Main endpoints |
|---|---|---|---|---|
| **Auth, OTP, PIN, registration** | `(auth)/*`, `components/auth/*` | `auth-service.ts`, `session-context.tsx` | `users` — `User`, `OTPChallenge`, `AuthSession`, `InstitutionMembership`; `users/services.py` | `POST /auth/login/`, `/auth/refresh/`, `/auth/logout/`, `/auth/otp/request/`, `/auth/otp/verify/`, `/auth/register/`, `/users/reset-pin/` |
| **Membership approval** | `dashboard/membership-approvals.tsx` | `academic-service.ts` (misnamed; calls memberships) | `users` — memberships | `GET/POST /institutions/:id/memberships/`, `…/approve/`, `…/reject/` |
| **Academic years & holidays** | `academic-workflow.tsx` | `academic-service.ts` | `academic` — `AcademicYear`, `Holiday`; `AcademicYearService`, `HolidayService` | `/academic-years/`, `…/activate/`, `…/archive/`, `/holidays/` |
| **Classes & sections** | `classes-workflow.tsx` | `academic-service.ts` | `academic` — `AcademicClass`, `Section`; `AcademicClassService` | `/classes/`, `…/archive/` |
| **Coaching batches** | `batches-workflow.tsx` | `academic-service.ts` | `academic` — same `AcademicClass` with `class_type=COACHING_BATCH` | `/classes/` |
| **Subjects** | inside teachers/exams/notes/timetable workflows | `academic-service.ts` / `teacher-service.ts` | `academic` — `Subject`; `SubjectService` | `/subjects/`, `…/deactivate/` |
| **Students** | `students-workflow.tsx` | `student-service.ts` | `students` — `StudentProfile`; `StudentService`, `StudentImportService` | `/students/`, `…/archive/`, `/students/import/preview/`, `/students/import/commit/`, `/students/me/contact-phone/` |
| **Enrollment & promotion** | `students-workflow.tsx` | `academic-service.ts` | `academic` — `Enrollment`; `EnrollmentService` | `/enrollments/`, `…/promote/`, `/enrollments/bulk-promote/`, `…/withdraw/` |
| **Teachers & subject assignment** | `teachers-workflow.tsx` | `teacher-service.ts` | `teachers` — `TeacherProfile`, `TeacherSubjectAssignment`; `TeacherService` | `/teachers/`, `…/deactivate/`, `…/reactivate/`, `…/subjects/` |
| **Attendance** | `attendance-workflow.tsx` | `attendance-service.ts` | `attendance` — periods/records/events; `AttendanceService` | `/attendance/periods/`, `/attendance/`, `/attendance/bulk/`, `/attendance/summary/` |
| **Leave** | `leaves-workflow.tsx` | `leave-service.ts` | `leaves` — applications/recipients/decisions; `LeaveService` | `/leave-applications/`, `…/approve/`, `…/reject/`, `…/withdraw/`, `…/history/` |
| **Exams, marks, results** | `exams-workflow.tsx` | `exam-service.ts` | `exams` — types/exams/marks/approvals; `ExamService`, `MarksService` | `/exam-types/`, `/exams/`, `…/marks/`, `…/submit/`, `…/approve/`, `…/reject/`, `…/publish/`, `…/results/`, `/my-results/` |
| **Class notes** | `notes-workflow.tsx` | `note-service.ts` | `notes` — `Note`; storage service for files | `/notes/`, `…/download/` |
| **Student documents** | `documents-workflow.tsx` | `student-document-service.ts` | `documents` — `StudentDocument`; storage service | `/documents/`, `…/download/` |
| **Timetable** | `timetable-workflow.tsx` | `timetable-service.ts` | `timetables` — `TimetableAssignment`; `TimetableService` (uses `attendance.AttendancePeriod`) | `/timetables/`, `/attendance/periods/` |
| **Feedback & observations** | `feedback-workflow.tsx` | `feedback-service.ts` | `feedback` — `TeacherFeedback`, `ClassQualityObservation` | `/feedback/teacher/`, `…/summary/`, `…/moderate/`, `/feedback/observations/`, `…/respond/` |
| **Reports** | `reports-workflow.tsx` | `report-service.ts` | `reports` — `ReportService` (aggregation only) | `/reports/summary/`, `/reports/attendance/monthly/` |
| **SMS / notifications** | `settings-workflow.tsx`, `layout/notification-center.tsx` | `notification-service.ts` | `common.notifications` + `communications` orchestrator | `/institutions/:id/sms/`, `…/sms/send/`, `/notifications/in-app/`, `…/devices/` |
| **Audit logs** | `settings-workflow.tsx` (Audit tab) | `notification-service.ts` | `common.audit` (`AuditEvent`, catalogue) | `GET /institutions/:id/audit-logs/` |
| **Plans / entitlements** | `settings-workflow.tsx` (Entitlements tab, currently display-only) | — | `subscriptions` — plans, entitlements, assignments | `/subscriptions/entitlements/`, `/platform/plans/`, `/platform/institutions/:id/plan-assignments/` |
| **AI tools** | `settings-workflow.tsx` (AI preview) | `notification-service.ts` | `common.ai` + `dev_ai_preview_view` | `POST /dev/ai/` (DEBUG only) |
| **Dashboard** | `dashboard/dashboard-view.tsx` + six role views | fixtures; live membership/timetable widgets | `users` memberships, `timetables`, `academic`, `attendance` (for live widgets) | mostly none; membership + timetable widgets call real APIs |

### Backend file map per feature (quick lookup)

```
Feature         models            services            views/urls
academic    →   apps/academic     services.py         views.py / urls.py
students    →   apps/students     services.py         views.py / urls.py
teachers    →   apps/teachers     services.py         views.py / urls.py
attendance  →   apps/attendance   services.py         views.py / urls.py
exams       →   apps/exams        services.py         views.py / urls.py
leaves      →   apps/leaves       services.py         views.py / urls.py
notes       →   apps/notes        services.py         views.py / urls.py
documents   →   apps/documents    services.py         views.py / urls.py
timetables  →   apps/timetables   services.py         views.py / urls.py
feedback    →   apps/feedback     services.py         views.py / urls.py
reports     →   apps/reports      services.py         views.py / urls.py
auth/users  →   apps/users        services.py         views.py / urls.py
tenant      →   apps/institutions middleware/context  views.py / urls.py
```

---

## 7. Shared platform services (`backend/apps/common/`)

| Subpackage | What it does | When you touch it |
|---|---|---|
| `audit/` | Immutable `AuditEvent` trail + event catalogue + query API | Adding an auditable action, reading audit tab |
| `notifications/` | SMS/email/push/in-app providers, delivery records, device tokens, templates | Changing message flow or delivery behavior |
| `storage/` | Provider-neutral file storage (`local`, `s3`), `StoredFile`, download URLs, validation | Notes/documents uploads, private media |
| `outbox/` | Transactional outbox for reliable async events + dispatcher | Adding an event that must not be lost |
| `tasks/` | Task base classes, locks, dead-letter records, retry views | Reliable Celery jobs |
| `cache/` | Redis cache wrapper, keys, invalidation, metrics | Expensive reads, subscription/institution caching |
| `ratelimit/` | Rate limiter + DRF throttles | Abuse protection for public/auth/SMS endpoints |
| `ai/` | Provider-neutral AI interface + deterministic Bangla mock | AI tools (currently mock only) |
| `observability/` | Shared-services probes, metrics, health view | Health endpoints, monitoring |
| `management/commands/` | `seed_demo_data`, `seed_loadtest_data`, `check_*` commands | Local setup and verification |

**Celery / scheduling**

- Config: `backend/config/celery.py`, settings section `CELERY_BEAT_SCHEDULE`.
- Workers consume priority queues: `high_priority`, `default`, `bulk`, `batch`.
- Key jobs: outbox sweep, absence SMS evaluation, monthly attendance SMS, notification delivery, storage cleanup.
- Local run:
  ```bash
  celery -A config worker --concurrency=2 -l INFO -Q high_priority,default,bulk,batch
  celery -A config beat -l INFO
  ```

---

## 8. Auth, tenancy and permissions — the three rules that explain most bugs

### Rule 1: Tenant comes from the request, not the client’s claim

- Frontend sends `X-Institution-ID` automatically (wired in `session-context.tsx` → `client.ts`).
- Backend verifies the authenticated user has an **ACTIVE** membership in that institution. Otherwise `403`.
- Queries are auto-filtered by the tenant contextvar (`TenantManager`). A missing tenant returns empty sets, not another tenant’s data.

**Symptom → cause**

| Symptom | Likely cause |
|---|---|
| Empty lists everywhere | No `X-Institution-ID` / no active tenant context |
| `403 INSTITUTION_NOT_ACTIVE` or forbidden | Suspended institution or missing active membership |
| `404` on a record you can see in DB | Record belongs to another institution (correct isolation) |
| `400` “Tenant context is required” | Endpoint called without header/URL tenant |

### Rule 2: Roles are membership-specific

- One user can have different roles in different institutions.
- Backend role enum has **five** roles: `HEAD_TEACHER`, `COACHING_DIRECTOR`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`.

> **Important inconsistency:** `ASSISTANT_HEAD_TEACHER` exists in the frontend (`types/roles.ts`, role switcher, workflows) but **not** in the backend `UserRole`. In production data an assistant head teacher is a `HEAD_TEACHER` membership with a designation. The frontend’s assistant role is effectively demo-only.

### Rule 3: Permissions are computed server-side

- `PermissionKey` = fine-grained actions (view/create/manage/publish/decide).
- `ROLE_PERMISSIONS` = role → allowed keys.
- `PERMISSION_ENTITLEMENT_REQUIREMENTS` = plan-gated permissions.
- `HasInstitutionPermission` + `required_permission` enforce it per view.
- Frontend `permissions` array comes from `/auth/me/permissions/` and should drive UI only.

**Quick check for “why 403?”**

```bash
# as the logged-in user
GET /api/v1/auth/me/permissions/   # with X-Institution-ID
```

Then inspect `ROLE_PERMISSIONS` and the view’s `required_permission`.

---

## 9. Reality check: live vs demo vs stale

This is the most useful section after time away.

### Live end-to-end (real API)

Auth/OTP/PIN, memberships/approvals, academic years, holidays, classes/batches, students, enrollments/promotion, teachers/subjects, attendance, leaves, exams/marks/results, notes, documents, timetable, feedback, reports, SMS send/logs, audit logs, in-app notifications, membership approvals, today’s timetable widget.

### Intentionally mock / display-only

| Area | Current behavior |
|---|---|
| **Role dashboards** | Metric cards, charts, activity feeds and pending-approval lists come from `fixtures/sample-dashboard.ts`. Only membership approvals and today’s timetable call real APIs. |
| **Students list** | Starts with `SAMPLE_STUDENTS`; replaced when the live fetch succeeds. If the API fails, demo rows remain visible. |
| **Settings → institution profile** | Form edits local state and shows a success toast; **no PATCH is sent** (`handleSaveProfile`). |
| **Settings → plan matrix** | Hardcoded display; no plan-management UI. Backend subscription APIs exist but are platform-owner oriented. |
| **Settings → AI tools** | Calls `POST /dev/ai/`, which is **DEBUG-only** and uses the deterministic mock provider. Premium entitlement is enforced server-side for real AI permissions. |
| **Reports export** | Monthly attendance **CSV is real** (client-side Blob built from live data). PDF/Excel export is not implemented. |
| **Dashboard role switcher / Assistant Head Teacher** | Frontend-only demo affordance; backend has no such role. |
| **`NEXT_PUBLIC_ENABLE_MOCK_FIXTURES`** | Parsed in `lib/env.ts` but not used to gate fixtures. |

### Stale documentation / registry

- `docs/API_CLIENT_AND_CONTRACTS.md` §4B still says M5 endpoints are “missing”; those backends are now implemented. Treat §4B as historical.
- `frontend/src/lib/api/endpoints.ts` still marks `SUBSCRIPTION_ENTITLEMENTS` as `PENDING_BACKEND_M5` although the backend endpoint exists.
- `docs/FRONTEND_ARCHITECTURE_AND_M7_INTEGRATION.md` describes the M6 fixture boundary; most workflows have since been wired to live APIs.
- `.env.example` documents `NEXT_PUBLIC_API_BASE_URL`; `client.ts` reads `NEXT_PUBLIC_API_URL` first. Set **both** (the local `.env.local` already does).
- `docs/FINAL_OWNER_HANDOFF.md` is the best high-level status snapshot, but its “M8/M9 outstanding” list is still accurate.

### Things worth verifying (potential risks, not confirmed bugs)

- `InstitutionListCreateView` and `InstitutionDetailView` use `AllowAny`, and the detail view is a `RetrieveUpdateAPIView`. That means institution creation/update is not role-gated at the view layer. If public onboarding is intentional, fine; otherwise this needs tightening.
- `StudentsWorkflow` leaves fixture rows visible on API failure. Good for demos, dangerous if mistaken for real data.
- `settings-workflow.tsx` is 1,300+ lines and mixes profile, SMS, audit, plans and AI. It is the most likely place for UI regressions.

---

## 10. The 80/20 playbook

### 10.1 Run it in five commands

```bash
# from repo root
docker compose up -d
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_demo_data

# frontend (separate terminal)
cd frontend && pnpm install && pnpm dev
```

- Backend: `http://127.0.0.1:8000/api/v1/`
- Frontend: `http://localhost:3000`
- Health: `curl http://127.0.0.1:8000/health/ready`
- Demo logins (PIN `246810`): Head Teacher `01711000001`, Teacher `01711000002`, Authorized Staff `01711000003`, Student `01711000004`, Pending Teacher `01711000099`.
- Full walkthrough: `docs/UI_TEST_WALKTHROUGH.md`.

### 10.2 “I need to change X” recipes

| Task | Files to touch (in order) |
|---|---|
| **Add/rename a field on a feature** | backend `models.py` → `makemigrations` → `serializers.py` → `services.py` (if rules) → frontend `lib/api/types.ts` → feature workflow |
| **Add a new API endpoint** | `apps/<app>/urls.py` → `views.py` (permission + tenant) → `serializers.py` → `services.py` → `tests/` → frontend `endpoints.ts` → `lib/api/<area>-service.ts` |
| **Change who can do something** | `apps/users/permissions.py` (`PermissionKey`, `ROLE_PERMISSIONS`, maybe entitlement mapping) → view `required_permission` → tests. Frontend nav/role lists are cosmetic. |
| **Add a new screen/feature** | `app/(dashboard)/<route>/page.tsx` → `components/features/<name>-workflow.tsx` → `lib/api/<name>-service.ts` → `lib/api/endpoints.ts` → add to `config/navigation.ts` → backend app if needed |
| **Change sidebar/nav by role** | `config/navigation.ts` + `components/layout/app-sidebar.tsx` / `mobile-nav.tsx` |
| **Change labels/text** | `lib/i18n/dictionaries.ts` (Bangla + English) |
| **Change dashboard cards** | `components/dashboard/views/<role>-view.tsx` + `fixtures/sample-dashboard.ts` |
| **Change SMS content/flow** | `apps/common/notifications/templates.py` + `services.py`; orchestration in `apps/communications/services.py` |
| **Change permissions/plan gating** | `apps/users/permissions.py` (`PERMISSION_ENTITLEMENT_REQUIREMENTS`) + `apps/subscriptions/constants.py` |
| **Add a Celery job** | `apps/common/tasks/*` or app `tasks.py` → settings `CELERY_BEAT_SCHEDULE` / `CELERY_TASK_ROUTES` |

### 10.3 Debugging in the right order

1. **Is the backend up?** `/health/live`, `/health/ready`.
2. **Is the request reaching the right tenant?** Check `X-Institution-ID` and `request.tenant`.
3. **Is the user a member?** `/auth/me/permissions/`.
4. **Is it a permission gap or a data gap?** 403 vs empty/404.
5. **Is the frontend using a fixture?** Search the component for `SAMPLE_` / `fixtures`.
6. **Is the backend failing or the frontend swallowing?** `StudentsWorkflow` and others use `Promise.allSettled` and fall back silently.
7. **Check the network tab** for path, method, status, and response envelope.
8. **Check tests** in the owning app for intended behavior before changing rules.

### 10.4 Traps to avoid

- Do **not** use `Model.objects` for cross-tenant admin work; use `all_objects` deliberately.
- Do **not** add a tenant-owned model without inheriting `TenantScopedModel`.
- Do **not** put business rules in serializers or views; the service layer is the convention.
- Do **not** trust frontend role gating as security.
- Do **not** assume `ASSISTANT_HEAD_TEACHER` is a backend role.
- Do **not** edit migrations by hand; run `makemigrations` and check drift in CI.
- Do **not** run `seed_demo_data` or `seed_loadtest_data` against production.
- Do **not** treat fixture-driven dashboard numbers as real analytics.

### 10.5 What you can safely ignore for most work

- `deploy/`, `scripts/`, `loadtests/`, `docs/M8_*`, `docs/M9_*` — operations/release material; only relevant when shipping.
- `components/dashboard/dashboard-showcase.tsx`, `components/layout/*-showcase.tsx`, `components/ui/*-showcase.tsx`, `components/features/features-showcase.tsx` — demo galleries used by the landing page/tests.
- `frontend/coverage/`, `.next/`, caches, `__pycache__` — generated.
- Legacy `docs/*` that describe pre-M7 fixture boundaries — historical context, not current truth.

---

## 11. Where to read next (in priority order)

| Need | Document |
|---|---|
| Current status, setup, demo accounts, known limitations | `docs/FINAL_OWNER_HANDOFF.md` |
| Local run + troubleshooting + commands | `docs/DEVELOPER_RUNBOOK.md` and `README.md` |
| Tenancy and `TenantScopedModel` contract | `docs/TENANCY.md` |
| Roles, permissions, object-level rules | `docs/ROLES_AND_PERMISSIONS.md` |
| Auth/identity/session behavior | `docs/AUTHENTICATION_AND_IDENTITY.md`, `docs/AUTHENTICATION_AND_SESSION_INTEGRATION.md` |
| API client, contracts, error model | `docs/API_CLIENT_AND_CONTRACTS.md` (skip §4B; it is stale) |
| Frontend architecture and conventions | `docs/FRONTEND_ARCHITECTURE_AND_M7_INTEGRATION.md` |
| Shared services (audit, notifications, storage, cache, outbox) | `docs/SHARED_SERVICES_OBSERVABILITY_AND_RUNBOOK.md` |
| Background jobs and scheduling | `docs/BACKGROUND_JOBS_AND_SCHEDULING.md` |
| Production/deployment (only when shipping) | `docs/PRODUCTION_CONFIGURATION.md`, `docs/M9_HOSTING_AND_DEPLOYMENT_ARCHITECTURE.md`, `docs/RELEASE_AND_ROLLBACK_RUNBOOK.md` |

---

## 12. Suggested 20% effort, 80% value plan for your first week back

1. **Day 1 — get it running and click through:** Docker up, seed demo, log in as each role, open all 15 dashboard routes. Note what looks wrong.
2. **Day 2 — verify the happy path per feature:** create a student → enroll → mark attendance → apply/approve leave → create exam → enter marks → publish results. This exercises most backend workflows.
3. **Day 3 — fix the highest-value gap:** the dashboard is still fixture-driven. Wiring the Head Teacher metrics/charts to `/reports/summary/` and `/attendance/summary/` gives the most visible “this is real” improvement.
4. **Day 4 — close obvious trust gaps:** settings profile save (wire to `PATCH /institutions/:id/`), stale endpoint statuses, and the env-var documentation mismatch.
5. **Day 5 — verify security boundaries:** cross-tenant access, Teacher read-only, Student self-only, Authorized Staff limits, and the `AllowAny` institution write path.

After that, only dive into M8/M9 deployment work when you actually have a hosting target and launch date.
