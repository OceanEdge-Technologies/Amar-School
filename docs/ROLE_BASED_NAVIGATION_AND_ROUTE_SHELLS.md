# Amar School — Role-Based Navigation and Route Shells (M6.4 / OCE-100)

**Specification Reference:** PRD Section 7 (Roles & Access), D01, D04, D08, D18, D30, D31, D32, D33, D34, D35  
**Linear Issue:** OCE-100 (M6.4: Implement Role-Based Navigation and Route Shells)  
**Parent Issue:** OCE-96 (Milestone 6: Frontend Development)  
**Implementation Date:** 2026-11-16  

---

## 1. Overview & Architectural Goals

Amar School serves non-technical educational administrators, faculty, staff, students, and coaching directors across Bangladesh. Following the completion of design tokens (D31), component foundations (D32), application shell (D33), interaction patterns (D34), and authentication screens (D35), Milestone 6.4 (OCE-100) establishes the complete **role-based navigation structure and route shells** across the six approved Release One roles and both institution types:

- **Approved Roles:** `HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`.
- **Institution Models:** Traditional K-12 Schools (`SCHOOL`) and Solo Coaching Centers (`COACHING_CENTER`).
- **Foundational Invariant:** Client-side navigation filters enhance usability and information architecture; server-side permission enforcement (`D18` / `has_institution_permission()`) remains authoritative and is integrated in Milestone 7.

---

## 2. D04 Role Navigation Visibility Scoping Matrix

The table below details the visibility and route availability for each role in accordance with PRD Section 7 and D04:

| Route Path | Navigation Section | Primary Modules | Head Teacher | Coaching Director | Assistant Head Teacher | Teacher (School) | Teacher (Coaching) | Authorized Staff | Student |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/dashboard` | `main` | Institutional Overview | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/academic` | `academic` | Academic Years, Calendar | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `/batches` | `academic` | Coaching Batches | ❌ | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ |
| `/classes` | `academic` | Classes & Sections | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `/students` | `academic` | Student Directory, Registry | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `/teachers` | `academic` | Faculty & Staff Directory | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `/attendance` | `academic` | Daily Attendance Marking | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/exams` | `academic` | Assessments, Marksheets | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| `/leaves` | `management` | Leave Requests & Decisions | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| `/notes` | `management` | Handouts, Class Notes | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ✅ |
| `/documents` | `management` | Restricted Documents | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| `/reports` | `management` | Performance Analytics | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `/settings` | `system` | Institution Configuration | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 3. Core Architecture & Components

```
frontend/src/
├── app/
│   ├── (dashboard)/
│   │   ├── layout.tsx                # Dashboard route group layout embedding AppShell + RoleRouteGuard
│   │   ├── dashboard/page.tsx        # /dashboard route shell
│   │   ├── academic/page.tsx         # /academic route shell (School only)
│   │   ├── batches/page.tsx          # /batches route shell (Coaching only)
│   │   ├── classes/page.tsx          # /classes route shell (School only)
│   │   ├── students/page.tsx         # /students route shell
│   │   ├── teachers/page.tsx         # /teachers route shell
│   │   ├── attendance/page.tsx       # /attendance route shell
│   │   ├── exams/page.tsx            # /exams route shell
│   │   ├── leaves/page.tsx           # /leaves route shell
│   │   ├── notes/page.tsx            # /notes route shell
│   │   ├── documents/page.tsx        # /documents route shell (School only)
│   │   ├── reports/page.tsx          # /reports route shell
│   │   └── settings/page.tsx         # /settings route shell
│   └── unauthorized/page.tsx         # Dedicated /unauthorized route
├── components/
│   ├── feedback/
│   │   └── unauthorized-state.tsx    # Accessible 403 Forbidden presentation state
│   └── layout/
│       ├── role-route-guard.tsx      # Client-side permission guard rendering UnauthorizedState
│       ├── route-shell.tsx           # Standardized page header, breadcrumbs, and role card
│       └── role-navigation-showcase.tsx # Live simulator testing all 6 roles & institutions
└── lib/
    └── session/
        ├── session-context.tsx       # Session state, sample users, post-login redirects, guard logic
        └── index.ts                  # Clean barrel export
```

---

## 4. Key Mechanisms & Implementation Highlights

### 4.1 Client Session Context (`session-context.tsx`)
- Provides `useSession()` offering `currentRole`, `institutionType`, `institutionName`, `user`, and `isRouteAllowed(pathname)`.
- Defines canonical sample user profiles (`SAMPLE_USERS`) for all 6 Release One roles.
- Maps approved post-login landing paths: all approved roles navigate to `/dashboard` by default (`getPostLoginRedirect()`).
- Facilitates instant developer/reviewer role switching for test harnesses without requiring mock database mutations.

### 4.2 `RoleRouteGuard` & `UnauthorizedState`
- Wraps every route in `(dashboard)/layout.tsx`.
- Dynamically checks `isRouteAllowed(pathname)` against the active role and institution type.
- **Allowed Access:** Renders the authorized route content.
- **Forbidden Access:** Renders `UnauthorizedState` with:
  - Accessible `role="region"` landmark and heading hierarchy.
  - Clear explanation in Bengali and English ("আপনার বর্তমান রোল [শিক্ষক] হিসেবে এই অংশটি দেখার অনুমতি নেই।").
  - Current role badge and institution badge.
  - One-click shortcuts to permitted routes for that role.
  - "ড্যাশবোর্ডে ফিরুন" (`/dashboard`) return button.
  - Role switcher affordance for interactive verification.

### 4.3 Standardized `RouteShell`
- Implements `PageHeader` with title, description, active breadcrumb list, and role badge.
- Renders an informative capabilities card documenting what operations the active role is entitled to perform in that module.
- Includes quick-action toolbar buttons ("ফিল্টার", "নতুন এন্ট্রি") ready for Milestone 6.6 workflow integrations.

### 4.4 Interactive Simulator (`RoleNavigationShowcase`)
- Embedded in the main showcase page (`/`).
- Allows reviewers to toggle between all 6 roles and both institution types (`SCHOOL` vs `COACHING_CENTER`).
- Displays a visual matrix breakdown comparing permitted visible routes vs hidden/forbidden routes.
- Renders a live route simulator allowing immediate verification of both successful 200 OK shells and 403 Unauthorized states.

---

## 5. Accessibility & Quality Standards

- **WCAG 2.2 AA Compliance:** 30 automated axe-core test suites passing with **0 violations**.
  - Strict heading order compliance (`h1` $\to$ `h2` $\to$ `h3`).
  - High contrast buttons, labels, and badges.
  - Keyboard focus trapping, skip-to-content support, and touch targets $\ge 44\text{px}$.
- **Unit & Integration Tests:** 12 test files, **145 tests passing (100%)**.
  - `src/tests/navigation/role-navigation.test.tsx`: 17 tests verifying role scoping, coaching vs school differences, mobile quick nav (max 4 items), post-login redirects, guard evaluation, and unauthorized presentation.
- **TypeScript & Linting:** 100% strict compliance (`tsc --noEmit`), ESLint passing with 0 warnings, Prettier formatting clean.
- **Static App Router Build:** Next.js 15 production build compiled with all static routes generated.
