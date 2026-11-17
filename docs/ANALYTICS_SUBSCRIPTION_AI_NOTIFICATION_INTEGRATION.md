# Analytics, Subscription, AI and Notification Integration (M7.6 / OCE-83)

## Overview

This document specifies the frontend-to-backend integration architecture for **Milestone 7.6 (OCE-83)** in Amar School.
The integration connects the canonical Next.js App Router frontend (`frontend/src/`) to verified versioned Django REST APIs for in-app notifications, SMS outbox delivery and tracking, multi-tenant audit logging, and development AI preview endpoints.

---

## 1. Verified Endpoints & API Contract

The typed notification and inspection service is implemented in `frontend/src/lib/api/notification-service.ts` using `apiClient` (`frontend/src/lib/api/client.ts`) for automatic tenant header (`X-Institution-ID`), Bearer token authentication, request timeout, and transparent 401 token refresh.

| Domain | Method | Endpoint Path | Description | Verified Backend App |
| :--- | :--- | :--- | :--- | :--- |
| **In-App Notifications** | `GET` | `/api/v1/notifications/in-app/` | List in-app notifications for authenticated user | `apps.common.notifications` |
| | `GET` | `/api/v1/notifications/in-app/unread-count/` | Retrieve unread notification count badge | `apps.common.notifications` |
| | `POST` | `/api/v1/notifications/in-app/<id>/read/` | Mark individual notification as read | `apps.common.notifications` |
| | `POST` | `/api/v1/notifications/in-app/mark-all-read/` | Mark all notifications as read for current user/tenant | `apps.common.notifications` |
| | `POST` | `/api/v1/notifications/devices/` | Register FCM push device token | `apps.common.notifications` |
| **SMS Tracking & Outbox** | `GET` | `/api/v1/institutions/<id>/sms/` | List SMS dispatch records with status/purpose filters | `apps.common.notifications` |
| | `POST` | `/api/v1/institutions/<id>/sms/send/` | Dispatch single or bulk outbound SMS | `apps.common.notifications` |
| **Multi-Channel Dispatch** | `POST` | `/api/v1/institutions/<id>/notifications/dispatch/` | Dispatch multi-channel broadcast to members | `apps.common.notifications` |
| | `GET` | `/api/v1/institutions/<id>/notifications/deliveries/` | Query notification delivery status across channels | `apps.common.notifications` |
| **Audit Logs** | `GET` | `/api/v1/institutions/<id>/audit-logs/` | Query tenant-scoped append-only audit trail | `apps.common.audit` |
| **AI Preview Tools** | `POST` | `/api/v1/dev/ai/` | Development question generation and note analysis | `apps.common.views` |

---

## 2. In-App Notification Center (`NotificationCenter`)

Implemented in `frontend/src/components/layout/notification-center.tsx` and mounted in `AppHeader`:
- **Unread Badge Counter**: Automatically queries `/api/v1/notifications/in-app/unread-count/` and displays a localized Bengali counter badge (e.g. `৩` new).
- **Interactive Flyout**: Accessible popover dialog with WCAG 2.2 Level AA compliance (`aria-expanded`, `aria-haspopup="dialog"`, `Escape` to close, click-outside handling).
- **Actions**:
  - "Mark as Read" per item calling `/api/v1/notifications/in-app/:id/read/`.
  - "Mark All as Read" calling `/api/v1/notifications/in-app/mark-all-read/`.
  - Refresh button calling `loadNotifications()`.
- **Category Indicators**: Differentiates between `ATTENDANCE` (Calendar), `EXAM` / `ACADEMIC` (Award), `EMERGENCY` (AlertTriangle), and `SYSTEM` (Info) with priority tags.

---

## 3. SMS Gateway & Outbox in Settings (`SettingsWorkflow`)

- **Role Authorization**: Accessible only to administrative leadership and staff (`HEAD_TEACHER`, `COACHING_DIRECTOR`, `AUTHORIZED_STAFF`), matching backend `BaseSMSTenantView` permissions.
- **SMS Quota Status**: Live tracking of used vs allocated SMS messages with percentage progress bar.
- **Outbound Logs Table**: Displays recipient phone, purpose, message preview, delivery status badge (`DELIVERED`, `SENT`, `QUEUED`, `FAILED`), and formatted timestamps.
- **Quick Dispatch Modal**: Accessible dialog validating phone numbers (+880...) and character count before queuing SMS to the Django transactional outbox.

---

## 4. Audit Trail & Compliance Inspection (`SettingsWorkflow`)

- **Role Authorization**: Scoped strictly to institutional leadership (`HEAD_TEACHER`, `COACHING_DIRECTOR`) enforcing the backend `AUDIT_VIEW` permission key.
- **Audit Logs Table**: Displays immutable security and event history (`ACADEMIC_YEAR_ACTIVATE`, `STUDENT_ENROLL`, `AUTH_LOGIN`), actor user/label, entity reference, source, and IP address.
- **Action Filters**: Filter by action code or query specific operations.

---

## 5. Development AI Preview Tools & PRD SEC-005 Isolation

- **Environment Restriction**: As mandated by PRD SEC-005 and requirement 6, the `/api/v1/dev/ai/` endpoint is active only when `DEBUG=True` in development.
- **Interactive Playground**:
  1. *Bangla Quiz Question Generator*: Inputs topic, class level, and question count; generates multiple-choice questions with correct answers, explanations, and difficulty ratings.
  2. *Study Note Analysis*: Takes classroom lecture text; extracts an executive summary, key concept tags, and review questions.
- **Production Guardrails**: In production environments where `DEBUG=False` raises HTTP 404, the UI displays an informative notice explaining that production AI activation requires an approved AI production contract, preventing unapproved exposure.

---

## 6. Fixture Boundaries (Pending M5 Backend Modules)

Per ADR D40, the following domains remain cleanly fixture-driven:
- **Reports & Analytics Summary (`OCE-49`)**: Institutional grade distribution, monthly attendance trends, and report export simulation in `ReportsWorkflow` remain driven by `SAMPLE_REPORTS_DATA`.
- **Subscription Plan Matrix (`OCE-50`)**: Basic Plan vs Premium AI feature comparison matrix in `SettingsWorkflow` remains fixture-driven per ADR D04 Section 9 and DEC-04 (payment gateways and fee collection deferred).

---

## 7. Quality Gates & Verification Evidence

All verification checks executed and passed on branch `feature/oce-83-analytics-subscription-ai-notification`:

| Check | Tool / Command | Result |
| :--- | :--- | :--- |
| **Notification Service Unit Tests** | `pnpm test src/tests/api/notification-service.test.ts` | 11/11 passed |
| **Notification Center Component Tests** | `pnpm test src/tests/components/notification-center.test.tsx` | 5/5 passed |
| **Full Vitest Suite** | `pnpm test` | 333/333 passed (26 files) |
| **Accessibility (WCAG 2.2 AA)** | `pnpm test src/tests/a11y/accessibility.test.tsx` | 51/51 passed (0 violations) |
| **TypeScript Strictness** | `pnpm type-check` (`tsc --noEmit`) | 0 errors |
| **Code Quality & Linting** | `pnpm lint` (`eslint .`) | 0 warnings, 0 errors |
| **Prettier Formatting** | `pnpm format` | All files compliant |
| **Next.js Production Build** | `pnpm build` | 22/22 static pages generated |
| **Backend System Checks** | `python manage.py check` | 0 issues |
| **Backend Ruff Linter** | `ruff check .` | All checks passed |
