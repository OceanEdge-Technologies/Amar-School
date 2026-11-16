# Amar School Frontend Architecture & Milestone 7 Integration Guide

## 1. Architectural Overview

Amar School's frontend is a clean Next.js 15 (App Router) application built from scratch in `frontend/`, providing a robust, accessible, and high-performance client experience for Bangladesh's primary/secondary schools and coaching centers.

### Technology Stack
- **Framework:** Next.js 15 (App Router, React 19, TypeScript strict mode)
- **Styling:** Tailwind CSS v4 with custom semantic design tokens (D31)
- **Icons:** Lucide React
- **Validation:** Zod schemas
- **Testing:** Vitest, React Testing Library, Axe-Core (automated WCAG 2.2 AA)
- **Tooling:** ESLint, Prettier

---

## 2. Directory Structure & Conventions

```
frontend/src/
├── app/                          # Next.js App Router
│   ├── (auth)/                   # Authentication route group
│   │   ├── login/
│   │   ├── verify-otp/
│   │   ├── register/
│   │   └── registration-pending/
│   ├── (dashboard)/              # Protected dashboard & feature route group
│   │   ├── dashboard/            # Role-specific dashboard overview
│   │   ├── students/             # Student directory & enrollment
│   │   ├── teachers/             # Faculty management
│   │   ├── classes/              # Formal school classes & sections
│   │   ├── batches/              # Coaching center batches
│   │   ├── academic/             # Academic years (D29) & holidays
│   │   ├── attendance/           # Daily attendance roster & SMS queue
│   │   ├── leaves/               # Leave applications & approval
│   │   ├── exams/                # Exams & publication gate (PERM-T009)
│   │   ├── notes/                # Study notes & handouts
│   │   ├── documents/            # Restricted archival records (D04)
│   │   ├── reports/              # Analytics & PDF/Excel exports
│   │   └── settings/             # Institution profile & plan entitlements
│   ├── layout.tsx                # Root layout with I18n & Session providers
│   ├── page.tsx                  # Home landing page with interactive showcases
│   └── unauthorized/             # Accessible 403 access-denied screen
├── components/
│   ├── ui/                       # Accessible foundational primitives (D32)
│   ├── layout/                   # AppShell, AppSidebar, AppHeader, MobileNav, MobileBottomBar (D33)
│   ├── patterns/                 # DataTable, DatePicker, FilterChip, Feedback states (D34)
│   ├── auth/                     # LoginForm, OTPVerification, RegistrationForm (D35)
│   ├── dashboard/                # MetricCard, AttendanceChart, ScheduleTable, Views (D37)
│   ├── features/                 # 12 Operational feature workflow components (D38)
│   └── feedback/                 # EmptyState, ErrorState, LoadingState, ConfirmationDialog
├── config/
│   └── navigation.ts             # Role-based navigation matrix & D04 scoping rules
├── fixtures/                     # Typed mock data (isolated from live API)
├── lib/
│   ├── i18n/                     # Bilingual dictionaries, formatters & context
│   ├── session/                  # Client-side session context & role simulator
│   ├── tokens/                   # Semantic color tokens, typography & spacing
│   └── utils.ts                  # ClassName merging and numeral conversion
└── types/                        # Strict TypeScript interfaces & contracts
```

---

## 3. Fixture Boundaries & Milestone 7 Integration Contracts

During Milestone 6, all interactive feature workflows operate on isolated client-side state and high-fidelity fixtures in `frontend/src/fixtures/sample-features.ts`.

### Milestone 7 Integration Handover Matrix

| Module / Feature | Current Fixture | Target Django REST API Endpoint | HTTP Method | Expected Payload / Response |
| :--- | :--- | :--- | :--- | :--- |
| **Auth / Login** | `sample-dashboard.ts` | `/api/v1/auth/login/` | `POST` | Req: `{ phone, pin }`<br>Res: `{ requires_otp, session_token }` |
| **Auth / OTP** | Simulated timer | `/api/v1/auth/verify-otp/` | `POST` | Req: `{ phone, otp_code }`<br>Res: `{ access_token, refresh_token, user }` |
| **Token Refresh** | Client session state | `/api/v1/auth/token/refresh/` | `POST` | Req: `{ refresh }`<br>Res: `{ access }` |
| **Students** | `SAMPLE_STUDENTS` | `/api/v1/students/` | `GET`, `POST` | Req: Student payload<br>Res: Paginated `StudentEnrollmentRecord[]` |
| **Teachers** | `SAMPLE_TEACHERS` | `/api/v1/teachers/` | `GET`, `POST` | Faculty records with workload and subject assignments |
| **Classes** | `SAMPLE_CLASSES` | `/api/v1/classes/` | `GET`, `POST` | Formal school classes, sections, and room allocations |
| **Coaching Batches** | `INITIAL_BATCHES` | `/api/v1/coaching-batches/` | `GET`, `POST` | Batches with capacity limits and schedules |
| **Academic Years** | `INITIAL_YEARS` | `/api/v1/academic-years/` | `GET`, `POST`, `PATCH` | Enforces single active academic year policy (ADR D29) |
| **Holidays** | `INITIAL_HOLIDAYS` | `/api/v1/holidays/` | `GET`, `POST` | National and institutional holiday calendar |
| **Attendance** | `INITIAL_ROSTER` | `/api/v1/attendance/records/` | `GET`, `POST` | Req: Daily roster records<br>Res: SMS alert queue dispatch confirmation |
| **Leave Management** | `INITIAL_LEAVES` | `/api/v1/leaves/applications/` | `GET`, `POST`, `PATCH` | Applications and approval status transitions |
| **Examinations** | `SAMPLE_EXAMS` | `/api/v1/exams/` | `GET`, `POST`, `PATCH` | Marks draft entry and publication approval (`PERM-T009`) |
| **Class Notes** | `SAMPLE_CLASS_NOTES` | `/api/v1/notes/` | `GET`, `POST` | Handouts with file upload and download counters |
| **Student Documents** | `SAMPLE_STUDENT_DOCUMENTS` | `/api/v1/documents/` | `GET`, `POST`, `DELETE` | Restricted archival storage; Head Teacher deletion (D04) |
| **Analytics & Reports** | `SAMPLE_REPORTS_DATA` | `/api/v1/reports/summary/` | `GET` | Aggregated attendance and grade distribution datasets |
| **Settings & Profile** | `SAMPLE_INSTITUTION_PROFILE` | `/api/v1/institutions/profile/` | `GET`, `PATCH` | Institution metadata, SMS quota, and entitlement tiers |

---

## 4. Key Architectural Policies & Security Boundaries

1. **Client-Side vs Server Enforcement:**
   - Client navigation, route guards, and UI disabling are user experience optimizations.
   - All role permissions (`PERM-T009`, document deletion, staff clerical bounds) MUST be enforced server-side in Milestone 7 Django permission classes.
2. **Plaintext Credential Safety:**
   - PINs and passwords must never be persisted in browser `localStorage` or `sessionStorage`.
   - JWT tokens should be managed via secure HTTP-only cookies or ephemeral in-memory session handlers.
3. **Strict Release One Scoping (DEC-04 / ADR D19):**
   - Fee payments, billing transactions, public notices, and independent guardian portal accounts are explicitly deferred and must not be wired into Release One API endpoints.

