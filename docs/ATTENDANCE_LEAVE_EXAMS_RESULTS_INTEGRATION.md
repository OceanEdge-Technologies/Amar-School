# Amar School — Attendance, Leave, Exams, and Results Integration Specification

**Linear Issue:** OCE-81 (M7.4)  
**Milestone:** Milestone 7 — Frontend–Backend Integration  
**Architecture Decision:** ADR D45 (Extends ADR D40)  
**Specification Date:** 2026-11-17  
**Status:** Approved & Verified

---

## 1. Executive Summary & Architectural Context

Milestone 7.4 (OCE-81) delivers the complete integration and hardening of the core academic operational workflows:

1. **Attendance Management** (`OCE-40` / M5.4)
2. **Leave Management** (`OCE-46` / M5.10)
3. **Exams & Assessment Scheduling** (`OCE-41` / M5.5)
4. **Marks Entry & Results Publication** (`OCE-42` / M5.6)

### ADR D40 Availability Matrix & Strict Boundary Enforcement

In accordance with the **Decision Register (ADR D40)** and explicit project governance:

- The backend Django applications for Attendance (`OCE-40`), Exams (`OCE-41`), Results (`OCE-42`), and Leaves (`OCE-46`) remain pending in the Milestone 5 backlog and are not yet built.
- **Zero fake backend endpoints, mock API routes, or simulated server persistence** have been fabricated.
- The canonical Next.js App Router frontend maintains clean, fixture-driven workflows utilizing verified fixtures (`SAMPLE_ATTENDANCE_ROSTER`, `SAMPLE_LEAVE_APPLICATIONS`, `SAMPLE_EXAMS`, `SAMPLE_EXAM_STUDENT_MARKS`) while enforcing the full role and security governance mandated by **D04 (Roles & Permissions Matrix)**.

---

## 2. Governance Rules & Role Permission Matrix

The implementation rigorously enforces the D04 specification and project invariants:

| Workflows & Features           | Governing Rules                           | Head Teacher / Director                | Teacher                                 | Student                                            | Authorized Staff                   |
| :----------------------------- | :---------------------------------------- | :------------------------------------- | :-------------------------------------- | :------------------------------------------------- | :--------------------------------- |
| **Attendance Recording**       | PRD FR-015, D04 Section 5                 | Allowed (Full edit & submit)           | Allowed (Class edit & submit)           | **View-Only** (Buttons disabled, read-only notice) | Allowed (Clerical submit)          |
| **Approved Leave vs Absence**  | D04, DEC-09                               | Distinct status; SMS suppressed        | Distinct status; SMS suppressed         | Visible in status                                  | Distinct status; SMS suppressed    |
| **Absence Alert Confirmation** | PRD FR-017, NFR-009                       | Bilingual itemized SMS count modal     | Bilingual itemized SMS count modal      | N/A                                                | Bilingual itemized SMS count modal |
| **Student Leave Decision**     | D04 Section 6.1                           | Allowed (Approve / Reject / Override)  | Allowed (Class Teacher decision)        | Prohibited                                         | Prohibited                         |
| **Teacher Leave Decision**     | D04 Section 6.2                           | **Sole Decision-Maker**                | **Prohibited** (D04 restriction notice) | Prohibited                                         | Prohibited                         |
| **Anti-Self-Approval**         | D04 Section 6.2, `PERM-T008`              | **Denied** on own application          | **Denied** on own application           | Denied                                             | Denied                             |
| **Marks Entry & Drafts**       | PRD FR-023, D04 Section 6.3               | Allowed (Draft & Submit)               | Allowed (Draft & Submit)                | Prohibited                                         | Prohibited                         |
| **Results Publication Gate**   | D04 Section 6.3, `PERM-T009`              | **Authorized to Publish** (with modal) | **Locked** (`PERM-T009` badge)          | Prohibited                                         | Prohibited                         |
| **Student Result Privacy**     | D04 Section 6.3, `PERM-T010`, `PERM-T001` | Full class roster                      | Full class roster                       | **Personal Sheet Only** (Unpublished hidden)       | Full class roster                  |

---

## 3. Workflow Implementation Details

### 3.1 Attendance Workflow (`AttendanceWorkflow`)

- **Role Gating:**
  - Enabled for `HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, and `AUTHORIZED_STAFF`.
  - For `STUDENT`, displays an informative banner:
    > "শিক্ষার্থী ভিউ: শুধুমাত্র উপস্থিতি রেকর্ড পর্যবেক্ষণ করা যাবে। উপস্থিতি পরিবর্তন বা জমা দেওয়ার অধিকার নেই।"
    > Status radio toggles and remarks inputs are rendered in disabled read-only states.
- **Approved Leave Suppression:**
  - Differentiates approved leave (`LEAVE`) from unexcused absence (`ABSENT`).
  - Features a banner clarifying that approved leaves automatically suppress guardian SMS alerts (PRD FR-017, DEC-09).
- **Unsaved State Tracking:**
  - Detects status and remarks edits with an `isDirty` state machine.
  - Displays a visual badge (`অসংরক্ষিত পরিবর্তন বিদ্যমান` / `Unsaved Changes`) until submission.
- **Guardian SMS Confirmation Dialog:**
  - Pre-submission modal displays itemized metrics: Total, Present, Absent, Late, Leave.
  - Explicitly confirms the number of absent students whose guardians will receive automated SMS notifications.

### 3.2 Leaves Workflow (`LeavesWorkflow`)

- **D04 Decision Routing:**
  - Student leave applications are decidable by designated teachers or leadership.
  - Teacher leave applications are strictly restricted to `HEAD_TEACHER` and `COACHING_DIRECTOR`. Teachers viewing teacher leave applications are presented with a D04 restriction badge:
    > "শুধুমাত্র প্রধান শিক্ষক শিক্ষকগণের ছুটি অনুমোদন করতে পারেন (D04)"
- **Anti-Self-Approval (`PERM-T008`):**
  - Compares application `applicantId` and names against active session user (`user.id`, `user.name`).
  - If self-approval is detected, Approve and Reject buttons are disabled, accompanied by a dedicated warning:
    > "নিজের ছুটির আবেদন নিজে অনুমোদন করা যাবে না (PERM-T008)"
- **Non-Destructive Form Validation:**
  - Validates required applicant name and reason fields.
  - If validation fails, inline error alerts are displayed while typed inputs are fully preserved.

### 3.3 Exams & Results Workflow (`ExamsWorkflow`)

- **Bangladesh Grading Scale (NCTB):**
  - Live calculation during marks entry:
    - $\ge 80\%$: **A+** (GPA 5.0)
    - $70\% - 79\%$: **A** (GPA 4.0)
    - $60\% - 69\%$: **A-** (GPA 3.5)
    - $50\% - 59\%$: **B** (GPA 3.0)
    - $40\% - 49\%$: **C** (GPA 2.0)
    - $33\% - 39\%$: **D** (GPA 1.0)
    - $< 33\%$: **F** (GPA 0.0)
- **Draft Marks Preservation:**
  - Marks Entry Drawer provides dual actions:
    - **Save Draft (`খসড়া সংরক্ষণ`):** Preserves draft scores in memory with status `MARKS_PENDING` without premature approval submission.
    - **Save & Submit (`খসড়া সংরক্ষণ ও অনুমোদন পাঠান`):** Transitions status to `PENDING_APPROVAL` with `approvalRequired: true`.
- **Publication Gate (`PERM-T009`):**
  - When an exam is `PENDING_APPROVAL`, only `HEAD_TEACHER` or `COACHING_DIRECTOR` sees the active "অনুমোদন ও প্রকাশ" button.
  - Non-leadership roles see a locked badge: "অনুমোদনের অপেক্ষায় (PERM-T009)".
  - Official publishing requires explicit confirmation via `ConfirmationDialog`.
- **Student Privacy Gate (`PERM-T010` & `PERM-T001`):**
  - Students are restricted to viewing only exams with `status === 'PUBLISHED'`. All scheduled, marks-pending, or unapproved exams are completely hidden from student views.
  - Viewing a published exam renders an individual Student Result Sheet dialog displaying the student's personal score and grade, preventing exposure of classmates' private marks.

---

## 4. Verification Evidence & Quality Gates

| Quality Gate              | Target / Threshold                            | Verified Result                    | Status   |
| :------------------------ | :-------------------------------------------- | :--------------------------------- | :------- |
| **New Integration Tests** | `attendance-leave-exams-integration.test.tsx` | 13/13 passed                       | **PASS** |
| **Full Vitest Suite**     | 29 test files, 100% pass                      | 366/366 passed in 6.53s            | **PASS** |
| **Accessibility Audit**   | axe-core (WCAG 2.2 AA)                        | 51/51 suites passed (0 violations) | **PASS** |
| **Strict TypeScript**     | `tsc --noEmit`                                | 0 errors                           | **PASS** |
| **ESLint**                | `pnpm eslint .`                               | 0 errors, 0 warnings               | **PASS** |
| **Prettier**              | `pnpm prettier --check .`                     | 100% compliant                     | **PASS** |
| **Production Build**      | `pnpm build`                                  | 22/22 static pages generated       | **PASS** |
| **Django System Check**   | `python manage.py check`                      | 0 issues                           | **PASS** |
| **Backend Ruff Linter**   | `ruff check backend/`                         | All checks passed                  | **PASS** |
