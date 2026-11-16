# Release One Feature Screens and Workflows Architecture (OCE-102 / M6.6)

**Milestone:** M6 — Frontend Development (Build from Scratch)  
**Linear Issue:** [OCE-102](https://linear.app/oceanedge/issue/OCE-102)  
**Architecture Decision Record:** ADR D38 (`docs/DECISION_REGISTER.md`)  
**Status:** Merged Preparation / Ready for Pull Request  
**Date:** 2026-11-16  

---

## 1. Overview and Goal

The goal of **Milestone 6.6 (OCE-102)** is to implement all approved frontend screens and interactive user flows for **Amar School Release One**. 

Building upon the canonical Next.js 15 frontend architecture, design tokens (D31), shared UI library (D32), responsive shell (D33), data-dense patterns (D34), authentication screens (D35), navigation shells (D36), and role-specific dashboards (D37), this release delivers **12 complete, interactive feature workflows** across both institution models (`SCHOOL` and `COACHING_CENTER`) and all six approved roles (`HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`).

Every feature is designed not as a disconnected screen, but as an **end-to-end operational task** with clear next steps, current status, accessible labels, validation summaries, and review/confirmation dialogs for consequential actions.

---

## 2. Release Boundaries and Out-of-Scope Guarantees

In strict adherence to **PRD Addendum v1.1** and **DEC-04 / D19**:
1. **Deferred Scope Strictly Omitted:**
   - **Fees & Fee Collection:** No fee management, collection desks, or online payment gateways are present (strictly deferred per DEC-04).
   - **Notice Board Broadcasts:** Formal notices module is omitted.
   - **Guardian Portal:** No login accounts, credentials, or self-service portals exist for guardians. Guardians receive automated SMS notifications only (per D04/D19).
2. **Fixture-Driven Pure Client-Side:** All workflows run against typed client-side fixtures (`frontend/src/fixtures/sample-features.ts`). No live Django REST API mutations or JWT token refreshes are performed; those belong to **Milestone 7**.
3. **Zero Legacy Code:** Built 100% from scratch in `frontend/`. No code was inspected or reused from legacy `next-frontend/`.

---

## 3. Architecture of the 12 Feature Workflows

All feature workflow components reside in `frontend/src/components/features/` and are mounted in their dedicated Next.js App Router routes under `frontend/src/app/(dashboard)/`:

| # | Route | Workflow Component | Key Capabilities & Approved Architectural Decisions |
|---|---|---|---|
| 1 | `/students` | `StudentsWorkflow` | Searchable directory (Bangla/English names, roll, ID), class & status filters, Add/Enroll Student modal with client-side validation, and Student Details drawer with status toggling. |
| 2 | `/teachers` | `TeachersWorkflow` | Faculty directory with designation filter, subject badges, assigned classes, Add Teacher modal (scoped to Head Teacher & Asst Head Teacher per D04), and Teacher Profile drawer. |
| 3 | `/classes` | `ClassesWorkflow` | Formal school class and section overview (Classes 6 through 10), room numbers, class teachers, student counts, and Add Class/Section modal. |
| 4 | `/batches` | `BatchesWorkflow` | Coaching batches roster, weekly schedules, instructor assignments, visual seat capacity progress bar (enrolled vs max capacity), and Create Batch modal for Coaching Director. |
| 5 | `/academic` | `AcademicWorkflow` | Dual-tab interface implementing **ADR D29**: Single active academic year policy (activating a year deactivates other years with confirmation notice) and Holiday Calendar with category badges. |
| 6 | `/attendance` | `AttendanceWorkflow` | Daily attendance roster with date picker, class selector, 4-way status toggle (`PRESENT`, `ABSENT`, `LATE`, `LEAVE`), summary metrics bar, "Mark All Present" bulk action, and "Submit Attendance" consequential action with confirmation dialog detailing absent students and automated SMS queue notification. |
| 7 | `/leaves` | `LeavesWorkflow` | Dual-tab leave management (Pending Applications vs History/Archive), "Apply for Leave" modal, and role-scoped "Approve" / "Reject" actions with live state updates and decision maker logging. |
| 8 | `/exams` | `ExamsWorkflow` | Exam list with status badges (`SCHEDULED`, `MARKS_PENDING`, `PENDING_APPROVAL`, `PUBLISHED`), Marks Entry drawer with live letter grade computation, and Head Teacher result publication gate enforcing **PERM-T009**. |
| 9 | `/notes` | `NotesWorkflow` | Subject handouts and study material repository, search and subject filters, simulated note download with counter update, and Upload Material modal. |
| 10 | `/documents` | `DocumentsWorkflow` | Restricted student document archive (birth certificates, TC, transcripts, guardian NID) enforcing **D04 clerical scope**: Authorized Staff & Head Teacher upload and verify; Head Teacher alone permanently deletes. |
| 11 | `/reports` | `ReportsWorkflow` | Academic analytics featuring visual Monthly Attendance Trend bars (Jan–Nov), Grade Distribution breakdown (A+ through C), and simulated PDF / Excel export actions. |
| 12 | `/settings` | `SettingsWorkflow` | Institution profile form (editable by Head Teacher / Coaching Director), active academic year and SMS gateway quota indicators, and Release One Plan Matrix comparing Basic Plan vs Premium AI Plan (per D04 Section 9) with explicit DEC-04 confirmation. |

---

## 4. Interactive Review Harness (`FeaturesShowcase`)

To facilitate rapid, comprehensive review without navigating 12 separate URLs, `FeaturesShowcase` (`frontend/src/components/features/features-showcase.tsx`) is mounted on the landing page (`frontend/src/app/page.tsx`):
- **12-Module Pill Navigation:** Switch between any of the 12 workflows with a single click.
- **Interactive Role Switcher:** Toggle between any of the six Release One roles (`HEAD_TEACHER`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`, `COACHING_DIRECTOR`) to observe role-scoped UI adaptations live (e.g. Head Teacher result publication gate vs teacher marks entry).
- **Scope Banner:** Confirms D04 and DEC-04 boundary compliance for each active module.

---

## 5. Verification and Quality Evidence

All quality gates pass with zero errors and zero warnings:

### 1. Vitest Unit & Integration Tests (100% Pass)
```bash
cd frontend && pnpm test
```
- **14 Test Files Passed** (14/14)
- **191 Tests Passed** (191/191)
- Comprehensive test suites covering all 12 workflows (`src/tests/components/feature-workflows.test.tsx`), role-based dashboards, authentication flows, shell navigation, and interaction patterns.

### 2. Accessibility Compliance (WCAG 2.2 AA via axe-core)
```bash
cd frontend && pnpm vitest run src/tests/a11y/accessibility.test.tsx
```
- **41 automated axe-core test suites passed** with **0 violations**.
- All interactive controls feature accessible labels (`aria-label`, explicit labels), keyboard focus rings, touch targets $\ge 44\text{px}$, and color contrast conforming to WCAG 2.2 AA standards.

### 3. TypeScript Strict Type-Checking
```bash
cd frontend && pnpm type-check
```
- Exited with code 0 (`tsc --noEmit`).

### 4. Code Quality & Formatting
```bash
cd frontend && pnpm lint && pnpm format
```
- ESLint passed with 0 errors and 0 warnings.
- Prettier formatted 100% of codebase.

### 5. Production Build
```bash
cd frontend && pnpm build
```
- All 22 static pages generated successfully (`○ (Static) prerendered as static content`).

