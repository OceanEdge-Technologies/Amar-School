# Amar School — Role-Specific Dashboards and Overview Screens (M6.5 / OCE-101)

**Specification:** D01–D04, PRD Addendum v1.1, DEC-02, DEC-04, and DEC-07  
**Milestone:** Milestone 6.5 (Build Role-Specific Dashboards and Overview Screens)  
**Status:** Implemented & Verified  

---

## 1. Executive Summary & Goals

Milestone 6.5 delivers the production-grade dashboard and overview experiences for all six Release One roles across both institution models (`SCHOOL` and `COACHING_CENTER`). In strict adherence to D01–D04 and PRD Addendum v1.1, each role's dashboard answers the user's primary daily operational questions with clear visual hierarchy, disciplined spacing, restrained color, and zero fabricated metrics or deferred features.

### Scope Boundary Principle
- **Frontend Presentation Layer (M6.5):** Implements accessible summary metrics, interactive attendance progress charts, pending approval action queues, daily teaching routines, student grade summaries, class handouts, quick actions, and activity feeds powered by isolated, typed fixtures.
- **Server-Side API Integration (M7):** Real Django REST API endpoints, JWT authentication tokens, live attendance writes, leave decision mutations, and server-side authorization enforcement remain strictly scheduled for Milestone 7 (`OCE-60` / `OCE-78` / `OCE-79`).
- **Security Boundary Invariant (D18):** Frontend dashboards and role visibility matrices are ergonomic affordances designed for usability and clarity. Every data request and state mutation is strictly authorized server-side at the Django API boundary.

---

## 2. Release-One Roles & Dashboard Information Architecture

| Role Code | Bangla Label | Institution Model | Core Daily Questions Answered | Primary Widgets & Presentation Components |
| :--- | :--- | :--- | :--- | :--- |
| `HEAD_TEACHER` | প্রধান শিক্ষক | School Only | • Today's student attendance rate?<br>• Teacher duty & leave status?<br>• Pending leave and exam sign-offs?<br>• Active class sections in operation? | • 4 Metric Cards (Attendance %, Teachers Present, Pending Items, Active Classes)<br>• Class-by-Class Attendance Progress Breakdown<br>• Pending Leave & Exam Publication Approvals (with decision actions)<br>• Quick Actions & Institutional Activity Feed |
| `COACHING_DIRECTOR` | কোচিং পরিচালক | Coaching Center Only | • Active coaching batches running today?<br>• Total enrolled students & seat capacity?<br>• Session attendance across batches?<br>• Pending admission requests? | • 4 Metric Cards (Active Batches, Enrolled Students, Batch Attendance %, Pending Admissions)<br>• Active Coaching Batches Today (timing, capacity, session rate)<br>• Quick Actions (Take Attendance, New Batch Notice, Student Roster)<br>• Coaching Session Activity Feed |
| `ASSISTANT_HEAD_TEACHER` | সহকারী প্রধান শিক্ষক | School Only | • School-wide attendance trends?<br>• Active classes in session?<br>• Upcoming term examinations?<br>• Teacher period coverage? | • 4 Metric Cards (Attendance %, Active Classes, Upcoming Exams, Present Teachers)<br>• Class-by-Class Attendance Monitor<br>• Quick Actions (Monitor Attendance, Inspection Routine, Exam Track)<br>• Academic Supervision Activity Timeline |
| `TEACHER` | শিক্ষক | School & Coaching Center | • What classes/batches do I teach today?<br>• Have I marked attendance for my section?<br>• Any pending student leave applications?<br>• What notes have I uploaded? | • 4 Metric Cards (Assigned Classes, Today's Periods, Attendance Marked, Student Leaves)<br>• Today's Teaching Schedule (Period, Class/Batch, Subject, Room, Status)<br>• Pending Student Leave Applications from assigned section<br>• Quick Actions (Mark Attendance, Upload Note, Enter Marks, Submit Leave) |
| `AUTHORIZED_STAFF` | অনুমোদিত কর্মী | School Only | • Pending student registration checks?<br>• Restricted certificates on archive?<br>• Total students in directory?<br>• Daily attendance log collection? | • 4 Metric Cards (Pending Registrations, Documents on File, Enrolled Students, Section Logs)<br>• Pending Registration Verification Queue<br>• D04 Staff Scope Notice (Upload/View restricted certificates; deletion prohibited)<br>• Quick Actions (Verify Registrations, Upload Document, Roster) |
| `STUDENT` | শিক্ষার্থী | School & Coaching Center | • What is my personal attendance %?<br>• When are my upcoming exams?<br>• What are my latest published grades?<br>• Where are my class lecture notes? | • 4 Metric Cards (Attendance Rate, Upcoming Exams, Latest GPA, Leave Status)<br>• Today's Class Routine (Period, Subject, Teacher, Room)<br>• Published Term Exam Results (Subject, Marks, Grade)<br>• Class Notes & Handouts (PDF Download)<br>• Quick Actions (Apply for Leave, View Attendance Log, Download Results) |

---

## 3. Component Architecture & Design System Integration

```
frontend/src/components/dashboard/
├── metric-card.tsx             # Accessible summary stat card with trend indicator and localized numbers
├── attendance-chart.tsx        # CSS/SVG progress overview with screen-reader data table fallback
├── pending-approvals.tsx       # Decision queue with interactive Approve / Reject state handling
├── schedule-table.tsx          # Class and teaching routine table with status badges
├── quick-actions.tsx           # Primary workflow navigation grid with keyboard focus rings
├── activity-feed.tsx           # Role-aware timeline with categorical badges and relative timestamps
├── views/
│   ├── head-teacher-view.tsx
│   ├── coaching-director-view.tsx
│   ├── assistant-head-teacher-view.tsx
│   ├── teacher-view.tsx
│   ├── authorized-staff-view.tsx
│   └── student-view.tsx
├── dashboard-view.tsx          # Dynamic container supporting normal, loading, empty, and error states
├── dashboard-showcase.tsx      # Interactive M6 review simulator embedded on landing page
└── index.ts                    # Barrel exports
```

### Accessibility Guarantees (WCAG 2.2 AA)
1. **Contrast & Sizing:** All text elements exceed 4.5:1 contrast; interactive buttons and cards maintain a minimum $44 \times 44\,\text{px}$ touch target.
2. **Heading Hierarchy:** All dashboard subcomponents support configurable `headingLevel` (`h2`, `h3`, `h4`) to ensure heading levels strictly increase by one in both standalone route shells (`h1` $\rightarrow$ `h2`) and embedded showcase harnesses (`h2` $\rightarrow$ `h3`).
3. **Screen-Reader Data Fallback:** The visual `AttendanceChart` includes an off-screen `sr-only` `<table>` with explicit column scopes, row data, and textual descriptions so screen-reader users receive equivalent tabular data.
4. **Accessible Loading & Alert Semantics:** `status="loading"` emits `aria-busy="true"` with localized loading text; `status="error"` emits `role="alert"`.

---

## 4. Verification Evidence & Quality Gates

- **Unit & Component Tests (`frontend/src/tests/components/role-dashboards.test.tsx`):**
  - 17 dedicated tests verifying all 6 roles, metric formatting, localized Bengali numerals, school vs coaching scoping, interactive approve/reject state updates, empty states, and error retries.
- **Automated Accessibility Testing (`frontend/src/tests/a11y/accessibility.test.tsx`):**
  - 38 axe-core test suites (0 violations) covering all dashboard components and role views.
- **Full Frontend Test Suite:**
  - 170 Vitest tests passing across 13 test files (100% pass rate).
- **TypeScript & Linting:**
  - Strict typing (`tsc --noEmit`) with 0 errors.
  - ESLint passing with 0 warnings.
  - Prettier formatting applied cleanly across all codebase files.
- **Production Static Build:**
  - Next.js 15 App Router production bundle compiled successfully with all static pages generated.
