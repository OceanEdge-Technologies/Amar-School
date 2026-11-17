# M8 — Performance, Scale & Hardening: Readiness Assessment & Delivery Plan

**Prepared by:** Cursor/TRAE engineering agent
**Date:** 2026-11-17
**Status:** Readiness assessment — **for owner review. No architectural decision is changed or approved by this document.**
**Authority:** D01–D12 (Linear Documents), Project Decision Register, PRD Addendum v1.1.

> This document records *verification results and recommendations only*. It does not
> approve any Draft specification, close any milestone, or mark any incomplete issue Done.

---

## 1. Verified repository state

| Item | Value |
| :--- | :--- |
| Repository | `OceanEdge-Technologies/Amar-School` |
| Current `main` commit | `2cc9d37015703a7390af4fb017d0739bba2750eb` |
| Working branch | `docs/m8-performance-hardening-readiness` (at the same commit; 0 ahead / 0 behind `origin/main`) |
| M7 final merge commit (handoff) | `2cc9d37015703a7390af4fb017d0739bba2750eb` — **matches `main` exactly (verified via `git rev-parse`)** |
| CI definition | `.github/workflows/ci.yml` — **4 jobs**: `lint`, `test-and-migrations` (PostgreSQL 16 + 2× Redis), `docker-build`, `frontend-quality` |
| Untracked (not committed, not part of this work) | `.cursor/` |

**Handoff fact verification**

| Supplied fact | Verified? | Evidence |
| :--- | :--- | :--- |
| OCE-60 (M7 parent) Done | Yes | Linear returns `status: Done` |
| M7 issues OCE-78…OCE-83 Done | Yes | Linear returns `Done` for all six |
| Merged PRs #40–#45 | Consistent | `git log` shows merge commits for exactly these PR branches on `main` |
| M7 merge commit `2cc9d37…` | Yes | `git rev-parse HEAD` = `2cc9d37015703a7390af4fb017d0739bba2750eb` |
| Post-merge CI passed 4 workflows | Not re-run here | CI workflow has 4 jobs; no local re-run performed in this pass |
| "Formal M7 Gate Review was completed" | **Not found in repository** | No gate-review artifact exists in `docs/` (see §7, discrepancy D-4) |

---

## 2. Confirmed next milestone

Per the authoritative Linear project description milestone sequence
(M0 → M9) and the Linear milestone objects, the next milestone after the completed
**M7 — Frontend–Backend Integration** is:

| Field | Value |
| :--- | :--- |
| **Milestone name** | **M8 — Performance, Scale & Hardening** |
| Milestone ID | `21ef7e8c-5361-4107-8afd-0f8076d28337` |
| **Gate** | **G6** |
| Parent issue | **OCE-61** (currently titled *"Complete M7 — Performance, Scale and Production Hardening"*) |
| Status | Milestone progress 0%; parent issue `Backlog` |
| Downstream milestone | M9 — Launch Readiness (Gate G7), parent OCE-62 |

> **Naming discrepancy (D-1, §7):** the milestone is named **M8** but its parent and
> children are titled **"M7.x"**. This document uses the authoritative milestone numbering (M8)
> and flags the title mismatch for owner correction rather than silently renaming anything.

---

## 3. Parent & child issue status

**Parent**

| Issue | Title (as stored) | Milestone (authoritative) | Status | Priority | Assignee |
| :--- | :--- | :--- | :--- | :--- | :--- |
| OCE-61 | Complete M7 — Performance, Scale and Production Hardening | M8 — Performance, Scale & Hardening | Backlog | None | — |

**Children** (all in milestone *M8 — Performance, Scale & Hardening*)

| Issue | Title (as stored) | Status | Priority | Assignee | Labels |
| :--- | :--- | :--- | :--- | :--- | :--- |
| OCE-84 | M7.1 — Performance Baseline and Representative Load-Test Plan | Backlog | None | — | — |
| OCE-85 | M7.2 — Database Query, Index and Tenant-Scoped Optimization | Backlog | None | — | — |
| OCE-86 | M7.3 — Cache, Background Job and Notification Throughput Testing | Backlog | None | — | — |
| OCE-87 | M7.4 — Security, Resilience and Failure-Injection Verification | Backlog | None | — | — |
| OCE-88 | M7.5 — Backup, Restore and Recovery Readiness Test | Backlog | None | — | — |

All five children are `Backlog`, unassigned, with no priority and no relations
(`blockedBy` / `blocks` / `relatedTo` are all empty in Linear).

---

## 4. Milestone objective & gate criteria (G6)

**Objective (Linear milestone description):** *"Prove production readiness through realistic
load and burst tests, query/index tuning, security and tenant-isolation testing,
dependency-outage exercises, backup/restore drills, and measured capacity. Resolve critical
findings before launch approval."*

**Parent acceptance statement (OCE-61):** *"Prove the approved scalability goals using
realistic representative data and measured workloads. Test at 2–3× expected peak, including
attendance spikes and result publication periods; tune database queries/indexes, cache and
job throughput; perform security and resilience testing; verify backup/restore drills and
document measured capacity and bottlenecks. Do not claim capacity without reproducible test
evidence."*

**D09 §12/§15 gates relevant to G6** (D09 is **Draft** — advisory until approved):

- Load tests cover realistic **list, attendance, report, and job** workloads.
- Scale-out claims are based on measurable tests, not assumptions.
- Scale-out targets referenced as *design directions, not guarantees.*

**G6 is passable only when:** the tested surface actually exists, the scale assumptions are
approved, and there is a representative staging/test environment to measure on. **None of
these three preconditions are currently satisfied** (see §5–§6).

---

## 5. Backend / API readiness assessment

### 5.1 Verified, implemented surface (eligible for M8 hardening)

Confirmed from `backend/apps/*/urls.py` and the frontend registry
`frontend/src/lib/api/endpoints.ts` (`status: VERIFIED_AVAILABLE`):

| Module | Backend app | Representative implemented endpoints |
| :--- | :--- | :--- |
| **M3 Core Platform** | `apps.users`, `apps.institutions` | login, refresh, logout, me, permissions, memberships, OTP request/verify/register, users, reset-pin, membership approve/reject, guardians + lookup, institutions, current tenant |
| **M4 Shared Services** | `apps.common` (storage, notifications, audit, outbox, cache, ratelimit, observability) + files/sms | file upload/download/delete, in-app notifications (+unread/read), device tokens, SMS list/send/detail, notification dispatch/deliveries, audit logs, health probes, dev AI preview |
| **M5.1 Academic Structure** | `apps.academic` | academic-years (+activate), classes, holidays, enrollments (+bulk-promote, promote, withdraw, archive) |

### 5.2 **Critical gap — Release One feature backends do not exist**

`frontend/src/lib/api/endpoints.ts` marks the following as `PENDING_BACKEND_M5`
(screens are **fixture-driven only**), and no corresponding Django app/URL exists:

| Feature area | Intended route | Missing backend issue | Linear status |
| :--- | :--- | :--- | :--- |
| Students CRUD | `/api/v1/students/` | OCE-38 (M5.2) | Backlog |
| Teachers management | `/api/v1/teachers/` | OCE-39 (M5.3) | Backlog |
| Attendance roster | `/api/v1/attendance/records/` | OCE-40 (M5.4) | Backlog |
| Exams & assessments | `/api/v1/exams/` | OCE-41 (M5.5) | Backlog |
| Marks & results approval | `/api/v1/results/approval/` | OCE-42 (M5.6) | Backlog |
| Leave management | `/api/v1/leaves/applications/` | OCE-46 (M5.10) | Backlog |
| Class notes | `/api/v1/notes/` | OCE-47 (M5.11) | Backlog |
| Student documents | `/api/v1/documents/` | OCE-48 (M5.12) | Backlog |
| Reports & analytics | `/api/v1/reports/summary/` | OCE-49 (M5.13) | Backlog |
| Subscription entitlements | `/api/v1/subscriptions/` | OCE-50 (M5.14) | Backlog |
| Teacher feedback/observations | `/api/v1/feedback/observations/` | OCE-53 (M5.17) | Backlog |
| Timetables | `/api/v1/timetables/` | OCE-57 (M5.21) | Backlog |

Additional M5 issues also still Backlog (not yet surfaced by the frontend):
OCE-51 (M5.15 teacher CSV import), OCE-52 (M5.16 student CSV import),
OCE-54 (M5.18 AI-assisted tools), OCE-55 (M5.19 guardian SMS), OCE-56 (M5.20 audit-event coverage).

**Consequence:** OCE-84 explicitly requires load tests of **"attendance peaks, result
publication, imports and reports"** — but attendance, results, imports and reports have **no
backend**. M8's headline workloads therefore cannot be measured today.

### 5.3 M5 completion status discrepancy (D-2, §7)

The Linear milestone **M5 — Core Features (split per module)** reports **7%** and its parent
**OCE-36** is **In Progress**, yet **M6 (Frontend)** and **M7 (Integration)** are both marked
**Done**. The repository confirms the feature backends are genuinely absent. So either:
(a) the M5 issues were not status-updated when M6/M7 shipped frontend + fixtures, or
(b) M5 is genuinely incomplete. The code supports **(b)**. This must be reconciled before M8.

---

## 6. Missing specifications & decisions

| # | Item | Current state | Why it blocks M8 |
| :--- | :--- | :--- | :--- |
| 1 | **Approved scale assumptions / measurable load targets** | **Absent.** D09 §12 gives design *directions* only ("not performance guarantees"). | OCE-84 requires workloads "from approved scale assumptions." None exist. |
| 2 | **D09 architecture/scalability spec** | **Status: Draft** (Linear doc) | M8 must prove "the approved scalability goals"; the governing spec is not approved. |
| 3 | **ARCH-OQ-008** (deployment topology, capacity targets, measured load profile) | Open (D09 §14) | Directly gates the baseline plan. |
| 4 | **ARCH-OQ-010** (RPO/RTO and DR target) | Open | OCE-88 explicitly says RPO/RTO may only be set "with explicit approval." |
| 5 | **Staging / representative test environment** | **Does not exist.** OCE-84 lists it as a dependency; production hosting decisions are M9 (OCE-89/90, Backlog). | Load tests need a representative environment. |
| 6 | **Provider selections** (SMS/push/email/AI/storage, ARCH-OQ-003/004) | Open; zero-cost mocks approved for dev (D17) | Throughput/outage tests of real providers are not possible against mocks; must be scoped as mock-level only. |

> RPO/RTO values, capacity targets, and scale assumptions are **product/operational decisions
> requiring owner approval**. This document does not propose specific numbers.

---

## 7. Dependencies, blockers & risks

**Discrepancies found (reported, not silently changed)**

| ID | Discrepancy | Sources compared |
| :--- | :--- | :--- |
| **D-1** | Post-M7 groups are labelled one milestone **low**: milestone *M8* holds parent OCE-61 "Complete **M7** …" and children OCE-84…88 "**M7**.x"; milestone *M9* holds parent OCE-62 "Complete **M8** …" and children OCE-89…93 "**M8**.x". | Linear milestone names vs issue titles |
| **D-2** | M5 milestone reports 7% and OCE-36 In Progress, but M6/M7 are Done and 12+ M5 feature backends are unimplemented. | Linear vs `endpoints.ts` / `backend/apps` |
| **D-3** | Project description lists source docs "in repo" at `docs/WORKFLOW.md` and `docs/School Management System Scalability Blueprint.md`; **neither exists in the repository** — the specs live as **Linear Documents** (D01–D12). | Linear project description vs repo `docs/` |
| **D-4** | Handoff states "a formal M7 Gate Review was completed," but **no gate-review artifact exists in the repository**. | Handoff vs repo |
| **D-5** | D09 §1 still names the frontend as `next-frontend/` (legacy, excluded) whereas the canonical frontend is `frontend/` (D30 / DEC-01). D09 is Draft. | D09 vs D30 / repo layout |

**Blockers for M8**

- **BL-1 (hard):** Release One feature backends (M5.2–M5.21) are not implemented → the
  attendance/results/imports/reports workloads M8 must test cannot be measured.
- **BL-2 (hard):** No approved scale assumptions or capacity targets (D09 Draft; ARCH-OQ-008).
- **BL-3 (hard):** No representative staging/test environment.
- **BL-4:** OCE-88 depends on an approved deployment design (M9 OCE-89/90) that is still Backlog;
  backup/restore drift from M9 scope.

**Risks**

| ID | Risk | Severity |
| :--- | :--- | :--- |
| R-1 | Attempting M8 against the current 3-module surface would produce a "green" gate that does not represent the real product. | High |
| R-2 | Overlap/duplication between M8 children (OCE-87/88) and M9 children (OCE-91/92) if ownership is not clarified. | Medium |
| R-3 | Backend foundation gaps in the 12+ features (permissions, tenant isolation, migrations) surfacing late during hardening. | High |
| R-4 | Measuring against mocks (D17) risks false provider-throughput conclusions. | Medium |

---

## 8. Recommended delivery sequence

**The milestone is not ready to implement as written.** Recommended sequence (owner decides A vs B):

**Decision gate (owner): which path?**

- **Path A — Complete Release One features first (recommended).**
  1. Reconcile M5 status (D-2) and renumber the post-M7 groups (D-1).
  2. Deliver M5 Release One feature backends as vertical slices (OCE-38 → … → OCE-57) per D12 §3.
  3. Then run M8 G6 hardening over a *complete* product surface.
  4. Then M9.

- **Path B — Narrow M8 to the implemented surface now.**
  1. Owner approves scale assumptions + capacity targets (closes ARCH-OQ-008).
  2. Provision a representative staging environment (pull forward the M9 hosting decision OCE-89).
  3. Explicitly re-scope M8 children to **M3 + M4 + M5.1** only; defer attendance/results/import/report
     tests until the features exist.
  4. Execute OCE-84 → OCE-85 → OCE-86 → OCE-87 → OCE-88 with that reduced scope documented.

Either path, recommended child order **within** M8 stays:
`OCE-84` (baseline plan) → `OCE-85` (DB/index tuning) → `OCE-86` (cache/job/notification throughput)
→ `OCE-87` (security/resilience/failure injection) → `OCE-88` (backup/restore), with a boundary
review against M9's OCE-91/92 to avoid duplication (R-2).

---

## 9. First implementation-ready issue

**No M8 issue is fully implementation-ready today.** OCE-84 is the correct *entry point*, but it
does not yet meet D12's Definition of Ready: its scope requires (a) *approved* scale assumptions
(absent — BL-2) and (b) a representative staging environment (absent — BL-3).

| Candidate | Ready now? | Exact condition that makes it ready |
| :--- | :--- | :--- |
| **OCE-84** — Performance Baseline and Representative Load-Test Plan | **Almost** — best first issue | Owner approves scale assumptions/capacity targets **and** a staging environment is designated (Path B), **or** Path A is chosen and M5 features land first |
| OCE-38 — M5.2 Student Profiles and Enrollment Management | Only after DoR check | Confirm the issue carries a complete Definition of Ready (purpose, roles, API contract, tenant/permission matrix, Given/When/Then AC) per D12 §2 |

**Recommendation:** take **OCE-84** as the M8 entry issue **only under Path B**, and treat the
approvals in §10 as its hard prerequisites. If the owner prefers Path A, the first ready issue
is **OCE-38** after its Definition of Ready is verified.

---

## 10. Exact approvals needed from the owner

1. **Choose Path A or Path B** (§8) — this determines whether M8 starts now or after M5 features.
2. **Approve measurable scale assumptions & capacity targets** (closes ARCH-OQ-008; unblocks OCE-84).
3. **Designate a representative staging/test environment** (pull forward or parallel the M9
   hosting/deployment decision OCE-89).
4. **Decide the RPO/RTO target** before OCE-88 (ARCH-OQ-010).
5. **Authorize correction of the naming/status discrepancies** D-1 (renumber M8/M9 groups) and
   D-2 (reconcile M5 completion status). *No rename or status change will be made without this.*
6. **Confirm M8↔M9 scope boundary** for backup/restore and security testing (R-2).
7. **Confirm whether D09 should be promoted from Draft to Approved** before M8 uses it as the G6 baseline.

---

## 11. Documentation created or updated

| Path | Change |
| :--- | :--- |
| `docs/M8_PERFORMANCE_SCALE_HARDENING_READINESS.md` | **Created** (this assessment) |

No other repository files were modified. No Linear issue was edited, closed, or renumbered.
