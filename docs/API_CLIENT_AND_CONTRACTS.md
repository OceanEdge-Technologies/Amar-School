# Amar School API Client, Typed Contracts & Error Handling (OCE-78 / M7.1)

## 1. Architectural Overview

As part of Milestone 7 (**Frontend–Backend Integration**), `frontend/src/lib/api/` establishes the centralized typed HTTP client and contract infrastructure connecting the Next.js App Router canonical frontend to the Django REST API backend (`/api/v1`).

```
frontend/src/lib/api/
├── client.ts        # Centralized ApiClient with base URL, timeout, retries, and cancellation
├── endpoints.ts     # Canonical registry of /api/v1 endpoints and backend availability status
├── errors.ts        # Standardized ApiError class, DRF error parser, and bilingual user messaging
├── index.ts         # Central module barrel export
├── query.ts         # Standardized loading, empty, error, and retry async state management
└── types.ts         # Strict TypeScript contracts conforming to backend serializers
```

---

## 2. API Client Features (`ApiClient`)

The `ApiClient` class provides a robust abstraction over native `fetch`:

1. **Configurable Base URL:**
   - Defaults to `process.env.NEXT_PUBLIC_API_URL` or `/api/v1`.
   - Normalizes paths and handles absolute URLs when necessary.
2. **Cancellation & Timeout Management:**
   - Configurable per-request `timeoutMs` (defaults to 15,000ms).
   - Uses `AbortController` to automatically abort timed-out requests and throw `ApiError.timeout()`.
   - Integrates caller-provided `AbortSignal` for graceful teardown on component unmount or manual cancellation.
3. **Multi-Tenant Scoping & Security:**
   - Injects `X-Institution-ID` header from request options or the active tenant context.
   - Injects `Authorization: Bearer <token>` header dynamically without storing secrets in `localStorage` or `sessionStorage`.
   - Sends `Accept-Language` header reflecting the user's active locale (`bn-BD` / `en-US`).
4. **Resilient Retry Policy:**
   - Transparent retry with exponential backoff and jitter for idempotent, transient failures.
   - Retryable conditions: Network drops (`TypeError: failed to fetch` / status 0), HTTP 429 Too Many Requests (respects `Retry-After` header), and HTTP 502/503/504 gateway/service errors.
   - Non-retryable conditions: HTTP 400 Validation, 401 Unauthorized, 403 Forbidden, 404 Not Found, 409 Conflict.
5. **Clean Response Parsing:**
   - Properly handles HTTP 204 No Content without JSON parsing errors.
   - Automatically parses JSON envelopes and handles fallback plain text or HTML error pages.

---

## 3. Structured Error Handling (`ApiError`)

The `ApiError` class normalizes all backend and network errors into a consistent structure with first-class **Bangla-first bilingual support**:

### Normalized Error Model

| Property | Type | Description |
| :--- | :--- | :--- |
| `status` | `number` | HTTP status code (or `0` for network drop / timeout) |
| `code` | `ApiErrorCode` | Standard error code (e.g. `VALIDATION_ERROR`, `RATE_LIMITED`, `TOKEN_EXPIRED`) |
| `message` | `string` | Technical English message for logs and debugging |
| `details` | `Record<string, string[]>` | Field-level validation error mapping (parsed from Django Rest Framework) |
| `traceId` | `string \| null` | Extracted from `X-Request-ID` or `X-Trace-ID` headers |
| `retryAfterSeconds` | `number \| undefined` | Extracted from `Retry-After` response header |
| `userMessage` | `{ bn: string; en: string }` | Localized user-friendly messages |

### Supported Error Codes & Bilingual Translations

| Code | HTTP Status | Bangla User Message | English User Message |
| :--- | :---: | :--- | :--- |
| `VALIDATION_ERROR` | 400 / 422 | প্রদত্ত তথ্যে কিছু ত্রুটি রয়েছে। দয়া করে সংশোধন করুন। | There are errors in the submitted data. Please correct them. |
| `UNAUTHORIZED` | 401 | আপনার সেশনের মেয়াদ শেষ হয়েছে। দয়া করে পুনরায় লগইন করুন। | Your session has expired. Please log in again. |
| `TOKEN_EXPIRED` | 401 | আপনার সেশনের মেয়াদ শেষ হয়েছে। দয়া করে পুনরায় লগইন করুন। | Your access token has expired. Please log in again. |
| `TOKEN_INVALID` | 401 | অবৈধ লগইন সেশন। দয়া করে পুনরায় সাইন ইন করুন। | Invalid session token. Please sign in again. |
| `PERMISSION_DENIED` | 403 | এই কাজটি করার প্রয়োজনীয় অনুমতি আপনার নেই। | You do not have permission to perform this action. |
| `ACCOUNT_PENDING` | 403 | আপনার অ্যাকাউন্টটি অনুমোদনের অপেক্ষায় রয়েছে। | Your account is pending institution approval. |
| `ACCOUNT_INACTIVE` | 403 | আপনার অ্যাকাউন্টটি বর্তমানে নিষ্ক্রিয় বা স্থগিত রয়েছে। | Your account is currently inactive or suspended. |
| `NOT_FOUND` | 404 | অনুরোধকৃত তথ্যটি সার্ভারে খুঁজে পাওয়া যায়নি। | The requested resource was not found. |
| `CONFLICT` | 409 | তথ্যের বিরোধ দেখা দিয়েছে। পৃষ্ঠাটি রিফ্রেশ করে আবার চেষ্টা করুন। | A conflict occurred with the existing data. Please refresh and try again. |
| `RATE_LIMITED` | 429 | অতিরিক্ত অনুরোধ করা হয়েছে। কিছুক্ষণ অপেক্ষা করে পুনরায় চেষ্টা করুন। | Too many requests. Please wait a moment and try again. |
| `ACCOUNT_LOCKED` | 429 | একাধিক ভুল পিনের কারণে অ্যাকাউন্ট সাময়িকভাবে লক করা হয়েছে। | Account temporarily locked due to consecutive failed attempts. |
| `SERVER_ERROR` | 500+ | সার্ভারে একটি সাময়িক সমস্যা হয়েছে। দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন। | A server error occurred. Please try again shortly. |
| `NETWORK_ERROR` | 0 | ইন্টারনেট সংযোগ বিচ্ছিন্ন অথবা সার্ভারে যোগাযোগ করা সম্ভব হচ্ছে না। | Network connection error. Unable to reach the server. |
| `TIMEOUT` | 0 | অনুরোধের সময়সীমা পার হয়ে গেছে। আপনার ইন্টারনেট চেক করে আবার চেষ্টা করুন। | Request timed out. Please check your connection and try again. |

---

## 4. Endpoint Inventory & Backend Verification Matrix

In accordance with the M7.1 readiness mandate, every frontend operation was audited against the Django codebase.

### A. Verified & Available Endpoints

These endpoints exist in the Django backend and are ready for integration in upcoming M7 tasks:

| Operation | Method | Route | Module | Django App / View |
| :--- | :---: | :--- | :--- | :--- |
| **Login** | `POST` | `/api/v1/auth/login/` | M3 | `apps.users.views.LoginView` |
| **Token Refresh** | `POST` | `/api/v1/auth/refresh/` | M3 | `apps.users.views.RefreshTokenView` |
| **Logout** | `POST` | `/api/v1/auth/logout/` | M3 | `apps.users.views.LogoutView` |
| **Current User (Me)** | `GET` | `/api/v1/auth/me/` | M3 | `apps.users.views.MeView` |
| **User Permissions** | `GET` | `/api/v1/auth/me/permissions/` | M3 | `apps.users.views.MyPermissionsView` |
| **User Memberships** | `GET` | `/api/v1/me/memberships/` | M3 | `apps.users.views.MyMembershipsView` |
| **OTP Request** | `POST` | `/api/v1/auth/otp/request/` | M3 | `apps.users.views.OTPRequestView` |
| **OTP Verify** | `POST` | `/api/v1/auth/otp/verify/` | M3 | `apps.users.views.OTPVerifyView` |
| **Register with OTP** | `POST` | `/api/v1/auth/register/` | M3 | `apps.users.views.RegisterWithOTPView` |
| **Users List / Create** | `GET`, `POST` | `/api/v1/users/` | M3 | `apps.users.views.UserListCreateView` |
| **Reset PIN** | `POST` | `/api/v1/users/reset-pin/` | M3 | `apps.users.views.ResetPinView` |
| **Memberships List** | `GET`, `POST` | `/api/v1/institutions/:id/memberships/` | M3 | `apps.users.views.InstitutionMembershipListCreateView` |
| **Membership Approve** | `POST` | `/api/v1/institutions/:id/memberships/:id/approve/` | M3 | `apps.users.views.ApproveMembershipView` |
| **Membership Reject** | `POST` | `/api/v1/institutions/:id/memberships/:id/reject/` | M3 | `apps.users.views.RejectMembershipView` |
| **Guardians List** | `GET`, `POST` | `/api/v1/institutions/:id/guardians/` | M3 | `apps.users.views.GuardianListCreateView` |
| **Guardian Lookup** | `GET` | `/api/v1/institutions/:id/guardians/lookup/` | M3 | `apps.users.views.GuardianLookupView` |
| **Institutions List** | `GET`, `POST` | `/api/v1/institutions/` | M3 | `apps.institutions.views.InstitutionListCreateView` |
| **Current Institution** | `GET` | `/api/v1/institutions/current/` | M3 | `apps.institutions.views.CurrentTenantView` |
| **Academic Years** | `GET`, `POST` | `/api/v1/academic-years/` | M5.1 | `apps.academic.views.AcademicYearListCreateView` |
| **Activate Academic Year** | `POST` | `/api/v1/academic-years/:id/activate/` | M5.1 | `apps.academic.views.AcademicYearActivateView` |
| **Classes / Batches** | `GET`, `POST` | `/api/v1/classes/` | M5.1 | `apps.academic.views.AcademicClassListCreateView` |
| **Holidays** | `GET`, `POST` | `/api/v1/holidays/` | M5.1 | `apps.academic.views.HolidayListCreateView` |
| **Enrollments** | `GET`, `POST` | `/api/v1/enrollments/` | M5.1 | `apps.academic.views.EnrollmentListCreateView` |
| **Bulk Promotion** | `POST` | `/api/v1/enrollments/bulk-promote/` | M5.1 | `apps.academic.views.EnrollmentBulkPromoteView` |
| **File Upload** | `POST` | `/api/v1/institutions/:id/files/upload/` | M4 | `apps.common.storage.views.StoredFileUploadView` |
| **File Download URL** | `GET` | `/api/v1/institutions/:id/files/:id/download/` | M4 | `apps.common.storage.views.StoredFileDownloadView` |
| **In-App Notifications** | `GET` | `/api/v1/notifications/in-app/` | M4 | `apps.common.notifications.views.InAppNotificationListView` |
| **Device Tokens** | `POST`, `DELETE`| `/api/v1/notifications/devices/` | M4 | `apps.common.notifications.views.DeviceTokenView` |
| **Audit Logs** | `GET` | `/api/v1/institutions/:id/audit-logs/` | M4 | `apps.common.audit.views.InstitutionAuditLogListView` |

---

### B. Identified Missing / Blocked Backend Endpoints

The following feature modules are implemented in the M6 frontend using isolated fixtures, but their corresponding Django backend endpoints have **not yet been implemented** because their Milestone 5 core backend tasks remain in the Linear Backlog:

| Feature Area | Intended Route | Missing Backend Linear Issue | Status in Roadmap |
| :--- | :--- | :---: | :--- |
| **Students CRUD** | `/api/v1/students/` | `OCE-38` (M5.2) | Backlog (Needs student profile model & CRUD) |
| **Teachers Management** | `/api/v1/teachers/` | `OCE-39` (M5.3) | Backlog (Needs faculty profile & subject assignments) |
| **Attendance Roster** | `/api/v1/attendance/records/` | `OCE-40` (M5.4) | Backlog (Needs attendance session models & SMS triggers) |
| **Exams & Assessments** | `/api/v1/exams/` | `OCE-41` (M5.5) | Backlog (Needs exam setup & schedules) |
| **Marks & Results** | `/api/v1/results/approval/` | `OCE-42` (M5.6) | Backlog (Needs grading rules & publication gate) |
| **Leave Management** | `/api/v1/leaves/applications/` | `OCE-46` (M5.10) | Backlog (Needs leave request & approval workflow) |
| **Class Notes & Handouts** | `/api/v1/notes/` | `OCE-47` (M5.11) | Backlog (Needs class note domain records) |
| **Student Documents** | `/api/v1/documents/` | `OCE-48` (M5.12) | Backlog (Needs restricted document metadata) |
| **Reports & Analytics** | `/api/v1/reports/summary/` | `OCE-49` (M5.13) | Backlog (Needs aggregated attendance/grade views) |
| **Subscription Entitlements** | `/api/v1/subscriptions/` | `OCE-50` (M5.14) | Backlog (Needs plan rules & limit checks) |
| **Teacher Observations** | `/api/v1/feedback/observations/`| `OCE-53` (M5.17) | Backlog (Needs pedagogical observation records) |
| **Timetables** | `/api/v1/timetables/` | `OCE-57` (M5.21) | Backlog (Needs timetable period/schedule models) |

> [!IMPORTANT]
> Frontend screens for these missing endpoints MUST remain fixture-driven until the corresponding M5 backend issues are implemented and merged. The contracts and mock boundaries are registered in `API_ENDPOINTS` with status `PENDING_BACKEND_M5`.

---

## 5. Verification & Quality Assurance Evidence

- **Unit & Contract Test Suites:**
  - `src/tests/api/api-client.test.ts` (11 tests passed): Verifies URL construction, query serialization, header injection, 204 handling, timeout cancellation, external signal abort, transient 429 retry with exponential backoff, and strict non-retry of 401/403.
  - `src/tests/api/api-errors.test.ts` (9 tests passed): Verifies DRF field validation parsing, 401/403/404/409/429/500 mapping, network failure handling, timeout formatting, and type guards.
  - `src/tests/api/api-endpoints.test.ts` (4 tests passed): Verifies parameter resolution, route syntax, available endpoint verification, and Linear dependency tracking for pending endpoints.
  - `src/tests/api/api-query-state.test.ts` (10 tests passed): Verifies `determineIsEmpty`, initial state creation, `useApiQuery` loading/success/empty/error states, refetch/retry, and `useApiMutation` lifecycle.
- **Full Frontend Test Suite:** **21 / 21 test files passed**, **269 / 269 tests passed**.
- **Automated Accessibility:** **51 / 51 axe-core suites passed with 0 violations**.
- **Static Compilation:** Next.js production bundle compiled cleanly with 22 / 22 static pages.

