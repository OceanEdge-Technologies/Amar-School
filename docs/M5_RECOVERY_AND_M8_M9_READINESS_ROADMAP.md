# M5 Recovery & M8/M9 Readiness Roadmap

**Prepared by:** Cursor/TRAE engineering agent
**Date:** 2026-11-17
**Status:** Planning & readiness only — **no Linear issue or status was changed to produce this document.**
**Supersedes nothing; complements** [M8_PERFORMANCE_SCALE_HARDENING_READINESS.md](./M8_PERFORMANCE_SCALE_HARDENING_READINESS.md) (PR #46, merged).
**Authority:** D01–D12 (Linear Documents), Project Decision Register, PRD Addendum v1.1.

---

## 1. Verified current state

| Item | Value |
| :--- | :--- |
| Repository | `OceanEdge-Technologies/Amar-School` |
| `main` (verified) | `5dac08c` — *Merge pull request #46 from OceanEdge-Technologies/docs/m8-performance-hardening-readiness* |
| PR #46 | **Merged** (treated as merged; not reopened/re-reviewed) |
| Preceding M7 merge | `2cc9d37015703a7390af4fb017d0739bba2750eb` (unchanged parent of `main`) |
| Working tree | clean except untracked `.cursor/` |
| CI (branch `main`) | **All green** — latest run `44038899657` (push, PR #46 merge) = **success**; PRs #41–#45 also success |
| CI config | `.github/workflows/ci.yml` — 4 jobs: `lint`, `test-and-migrations`, `docker-build`, `frontend-quality` |

**Backend applications present:** `institutions`, `users`, `academic`, `common`, `api`.
**No application exists for:** students, teachers, attendance, exams, results, leave, notes, documents (business), reports, subscriptions, feedback, timetables.

---

## 2. M5 implementation audit

### 2.1 Method
Cross-checked: Linear issues OCE-37…OCE-57, backend `apps/*/models.py` + `apps/*/urls.py`,
the frontend API registry `frontend/src/lib/api/endpoints.ts`, the fixture directory
`frontend/src/fixtures/`, and the M7 integration commits
(`78f45f5`, `7be5109`, `1b82b2a`).

**Decisive evidence:** the M7.x integration commits for attendance/leave/exams/results
(OCE-81), notes/documents/feedback/timetable (OCE-82) and notifications/AI (OCE-83) changed
**only `frontend/**` and `docs/**`** — **zero `backend/` files**. Attendance, leave, exams and
results were therefore integrated against **fixtures/contracts**, not a backend.

### 2.2 Classification

**REAL backend implementation (eligible as-is):**

| Module | Issue | Backend evidence |
| :--- | :--- | :--- |
| M5.1 Institution Academic Structure | OCE-37 (Done) | `apps/academic/models.py`: `AcademicYear`, `AcademicClass`, `Section` (future-ready, not exposed), `Holiday`, `Enrollment`; routes in `apps/academic/urls.py`; tests `academic/tests/*` |
| M3 platform (prereq) | — | `apps/users` (membership, OTP, session, `Guardian`, `StudentGuardian`), `apps/institutions` |
| M4 shared services (prereq) | — | `apps/common` (outbox, audit, notifications/SMS, storage, tasks, cache, ratelimit, observability) |

**PARTIAL (data exists only inside M5.1's scope):**
- **Student data is not a domain module.** `Enrollment.student` references an auth user; there is
  **no Student profile** (demographics, admission number, guardian links as a managed profile).
  Guardian records exist (`users.Guardian`/`StudentGuardian`) but student profile CRUD does not.
- **Teacher data is not a domain module.** Teacher = `InstitutionMembership` role only; no teacher
  profile, subject specialization or assignment records.

**MISSING backend (fixture-only in frontend; endpoint registry `PENDING_BACKEND_M5`):**

| # | Feature | Frontend route | Linear issue | Status | Fixture |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Students CRUD | `/api/v1/students/` | OCE-38 (M5.2) | Backlog | `sample-students.ts` |
| 2 | Teachers management | `/api/v1/teachers/` | OCE-39 (M5.3) | Backlog | `sample-features.ts` |
| 3 | Attendance roster | `/api/v1/attendance/records/` | OCE-40 (M5.4) | Backlog | `sample-features.ts` (`SAMPLE_ATTENDANCE_ROSTER`) |
| 4 | Exams & assessments | `/api/v1/exams/` | OCE-41 (M5.5) | Backlog | `SAMPLE_EXAMS` |
| 5 | Marks & results approval | `/api/v1/results/approval/` | OCE-42 (M5.6) | Backlog | `SAMPLE_EXAM_STUDENT_MARKS` |
| 6 | Leave management | `/api/v1/leaves/applications/` | OCE-46 (M5.10) | Backlog | `SAMPLE_LEAVE_APPLICATIONS` |
| 7 | Class notes | `/api/v1/notes/` | OCE-47 (M5.11) | Backlog | `sample-features.ts` |
| 8 | Student documents | `/api/v1/documents/` | OCE-48 (M5.12) | Backlog | `sample-features.ts` |
| 9 | Reports & analytics | `/api/v1/reports/summary/` | OCE-49 (M5.13) | Backlog | `SAMPLE_REPORTS_DATA` |
| 10 | Subscriptions/entitlements | `/api/v1/subscriptions/entitlements/` | OCE-50 (M5.14) | Backlog | fixture plan matrix |
| 11 | Student CSV import | (import flow) | OCE-51 (M5.15) | Backlog | — |
| 12 | Teacher CSV import | (import flow) | OCE-52 (M5.16) | Backlog | — |
| 13 | Teacher feedback/observations | `/api/v1/feedback/observations/` | OCE-53 (M5.17) | Backlog | `sample-features.ts` |
| 14 | AI-assisted tools (premium) | `/api/v1/dev/ai/` (dev mock only) | OCE-54 (M5.18) | Backlog | mock AI provider |
| 15 | Guardian SMS workflows | (event rules) | OCE-55 (M5.19) | Backlog | — |
| 16 | Domain audit-event coverage | (cross-module) | OCE-56 (M5.20) | Backlog | — |
| 17 | Timetables | `/api/v1/timetables/` | OCE-57 (M5.21) | Backlog | `sample-features.ts` |

**Not in scope (correctly deferred):** OCE-43 Fees/Payments, OCE-44 Notices, OCE-45 Parent Portal — all `Canceled`.

### 2.3 Status reconciliation
Linear milestone **M5 reports 7%**, parent **OCE-36 In Progress**, children OCE-38…57 `Backlog`
— which **matches the code**. M6/M7 are `Done` because they delivered frontend + integration
against fixtures (per DEC fixtures, e.g. D45). **There is no missing status update: M5 is genuinely
incomplete.** (This resolves discrepancy D-2 from the previous report in favour of "M5 truly open".)

---

## 3. M5 recovery roadmap

Each missing module becomes **one vertical slice** per D12 §3:
specification → contract → backend → (frontend rewire) → tests → integration review → acceptance.
Every slice must, per the standard acceptance criteria in these issues, include: tenant isolation,
role/permission restrictions, automated tests + reproducible evidence, and documentation.
**Tests expected per module** (mirroring `academic/tests/`): `test_models`, `test_api`,
`test_permissions`, `test_isolation`, `test_services`.

### 3.1 Dependency-aware recovery order (recommended)

**Wave 1 — Foundations (unblocks the most downstream work)**
1. **OCE-38 — M5.2 Student Profiles & Enrollment Management** (extends M5.1 enrollment; guardian links exist in M3)
2. **OCE-39 — M5.3 Teacher Profiles, Subjects & Assignments** (extends M3 memberships)
3. **OCE-50 — M5.14 Subscription Plans & Entitlements** (gates AI/SMS/student limits → needed by wave 4)
4. **OCE-47 — M5.11 Notes** · **OCE-48 — M5.12 Documents** (use M4 private storage; depend on students/classes)

**Wave 2 — Core academic operations**
5. **OCE-40 — M5.4 Attendance** (needs students + classes + holidays)
6. **OCE-41 — M5.5 Exams** → **OCE-42 — M5.6 Marks/Results**
7. **OCE-46 — M5.10 Leave** · **OCE-57 — M5.21 Timetable** · **OCE-53 — M5.17 Feedback**

**Wave 3 — Data operations & reporting**
8. **OCE-51 — M5.15 Student CSV Import** · **OCE-52 — M5.16 Teacher CSV Import**
9. **OCE-49 — M5.13 Analytics & Reports** (needs attendance + results)

**Wave 4 — Automation & premium**
10. **OCE-55 — M5.19 Guardian SMS** (needs attendance + results + entitlements + M4 SMS)
11. **OCE-54 — M5.18 AI-Assisted Tools** (needs entitlements + M4 AI interface)

**Wave 5 — Cross-cutting close-out**
12. **OCE-56 — M5.20 Domain Audit-Event Coverage** (after all emitters exist)

**Rationale:** data foundations first; entitlements early because premium gating is a hard
dependency of waves 4; reporting/SMS last because they aggregate attendance and results.

### 3.2 Preserve completed work
- **M5.1 (OCE-37)** stays as-is; new modules extend, not rewrite it.
- **M6/M7** stay `Done`; M5 slices will **flip** `endpoints.ts` entries from
  `PENDING_BACKEND_M5` → `VERIFIED_AVAILABLE` and retire the matching fixtures.
- No approved decision is reopened; the fixture-driven boundaries (D45 etc.) are **transitional**
  and end naturally as each backend lands.

---

## 4. M8 / M9 reconciliation

**M8 — Performance, Scale & Hardening** (gate **G6**), milestone `21ef7e8c…`, parent OCE-61,
children OCE-84…88 (all Backlog).
**M9 — Launch Readiness** (gate **G7**), milestone `74d8f809…`, parent OCE-62,
children OCE-89…93 (all Backlog).

### 4.1 Inconsistencies found (reported, not changed)

| ID | Inconsistency | Detail |
| :--- | :--- | :--- |
| D-1 | **Off-by-one milestone labels in issue titles** | Milestone *M8* holds parent **OCE-61 "Complete M7 …"** and children **OCE-84…88 titled "M7.x"**. Milestone *M9* holds parent **OCE-62 "Complete M8 …"** and children **OCE-89…93 titled "M8.x"**. |
| D-6 | **Wrong gate in OCE-62 description** | OCE-62 says *"M8 Gate G4"*; the project description puts M9 at gate **G7** (G4 is the M6 frontend gate). |
| D-7 | **Duplicate "M7.x" numbering** | OCE-78…83 (M7 integration, Done) and OCE-84…88 (M8 hardening, Backlog) share the "M7.x" prefix. |
| D-8 | **Missing relations** | OCE-84…88 and OCE-89…93 have no `blockedBy`/`blocks` links despite hard dependencies (e.g. OCE-88 needs the deployment design from OCE-89/90). |

### 4.2 M8 ↔ M9 boundary (proposed clarification)
- **M8 (G6) = non-production proof of scale & resilience:** load/burst tests at 2–3× peak,
  query/index tuning, cache/job/notification throughput, security & tenant-isolation testing,
  failure injection, and a **backup/restore drill in a non-production environment** (OCE-84…88).
- **M9 (G7) = production readiness:** hosting/deployment decision, production infra & secrets,
  CI/CD release + migration + rollback, production monitoring/alerting/runbooks, UAT + security
  sign-off, go-live checklist (OCE-89…93).
- **Overlap to resolve:** backup/restore (OCE-88 vs OCE-92) and security testing (OCE-87 vs OCE-93).
  Recommendation: M8 **proves the mechanism** on non-prod; M9 **operationalises it** in production.
  **Owner decision required** to confirm this split.

---

## 5. Readiness prerequisites (decision requests — no values invented)

| # | Prerequisite | Blocks | Owner decision needed |
| :--- | :--- | :--- | :--- |
| P-1 | **Approved measurable scale assumptions & capacity targets** (D09 §12 gives design *directions*, not guarantees) | OCE-84 (all M8) | Approve concrete targets |
| P-2 | **D09 status** = currently **Draft** | M8 G6 baseline | Promote D09 Draft→Approved, or authorise M8 against Draft with caveats |
| P-3 | **ARCH-OQ-008** (deployment topology, capacity targets, measured load profile) | OCE-84 | Resolve |
| P-4 | **ARCH-OQ-010** (RPO/RTO and DR target) | OCE-88 | Resolve before OCE-88 |
| P-5 | **Representative staging/test environment** (listed as an OCE-84 dependency; hosting is an M9 decision) | OCE-84…88 | Approve a staging target / pull forward OCE-89 |
| P-6 | **Provider decisions** (SMS/push/email/AI/storage — ARCH-OQ-003/004) | OCE-86, OCE-87 | Confirm testing is against approved zero-cost mocks (D17) only |
| P-7 | **Product completeness** — 17 M5 modules unimplemented | all of M8 (headline workloads: attendance, results, imports, reports) | Choose Path A (finish M5 first) or Path B (narrow M8 to M3+M4+M5.1) |

> RPO, RTO, capacity numbers and scale targets are **product/operational decisions** and are
> deliberately left unset in this document.

---

## 6. Blockers & risks

| ID | Blocker / Risk | Severity | Affects |
| :--- | :--- | :--- | :--- |
| BL-1 | 17 (of 18) Release One feature backends absent — M8's own workloads (attendance/result/import/report) cannot be measured | **High** | M8 entirely |
| BL-2 | No approved scale assumptions / capacity targets (P-1) | **High** | OCE-84 |
| BL-3 | No representative staging environment (P-5) | **High** | OCE-84…88 |
| BL-4 | D09 still Draft (P-2) | Medium | M8 G6 claim |
| BL-5 | M8↔M9 scope overlap unresolved (backup, security) | Medium | OCE-87/88 vs 92/93 |
| R-1 | A "green" G6 measured on the 3-module surface would misrepresent the product | **High** | governance |
| R-2 | Milestone/title/gate mislabels (D-1, D-6, D-7) risk mis-scoped agent work | Medium | planning |
| R-3 | Feature-foundation gaps (permissions, tenant isolation, migrations) surfacing late | **High** | M5→M8 |

---

## 7. Recommended next issue

**Immediate (unblocks everything):** the first **M5 recovery** slice —
**OCE-38 — M5.2 Student Profiles and Enrollment Management** — because it is the data
foundation that attendance, results, SMS, imports and reporting all depend on, and it removes
the largest single blocker (BL-1).

- **Before implementation, confirm OCE-38 meets D12's Definition of Ready** (purpose, actors/roles,
  happy-path workflows, field list, API contract, tenant/permission matrix, Given/When/Then AC).
- **Under the alternative "narrow M8" path,** the entry issue is **OCE-84** (Performance Baseline),
  gated by P-1 and P-5.

**No issue is implementation-ready until the owner chooses Path A or Path B (P-7).**

---

## 8. Approvals needed from the owner

1. **Choose Path A (finish M5 recovery first — recommended) or Path B (narrow M8 now).**
2. **Authorise the M5 recovery order** in §3.1 (or amend it).
3. **Confirm OCE-38 as the first implementation slice** (or name a different first issue).
4. **Resolve P-1, P-3, P-4** (scale/capacity/RPO-RTO) before M8 measurement work.
5. **Decide P-2** (promote D09 or authorise M8 against the Draft).
6. **Approve P-5** (staging environment) and **P-6** (mock-only provider testing).
7. **Confirm the M8↔M9 boundary** in §4.2.
8. **Authorise correction of D-1, D-6, D-7, D-8** (Linear labels/gates/relations). *No Linear
   change will be made without this.*

---

## 9. Documentation created or updated

| Path | Change |
| :--- | :--- |
| `docs/M5_RECOVERY_AND_M8_M9_READINESS_ROADMAP.md` | **Created** (this document) |

No other repository files were modified. No Linear issue was created, edited, renumbered,
re-prioritised, or closed.
