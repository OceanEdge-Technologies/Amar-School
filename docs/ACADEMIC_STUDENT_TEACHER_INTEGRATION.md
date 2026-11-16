# Academic, Student and Teacher Workflow Integration (M7.3 / OCE-80)

## Overview

This document details the frontend-to-backend integration architecture for **Milestone 7.3 (OCE-80)** in Amar School.
The integration connects the canonical Next.js App Router frontend (`frontend/src/`) to verified versioned Django REST APIs (`/api/v1/`) for academic calendars, class/batch structures, student enrollments, promotions, and teacher institution memberships.

---

## 1. Verified Endpoints & API Contract

The typed academic service is implemented in `frontend/src/lib/api/academic-service.ts` and uses `apiClient` (`frontend/src/lib/api/client.ts`) for automatic tenant header (`X-Institution-ID`), Bearer authentication, request timeout, and transparent 401 token refresh.

| Entity | Method | Endpoint Path | Description | Verified Backend App |
| :--- | :--- | :--- | :--- | :--- |
| **Academic Years** | `GET` | `/api/v1/academic-years/` | List academic years for tenant | `apps.academic` |
| | `POST` | `/api/v1/academic-years/` | Create academic year | `apps.academic` |
| | `POST` | `/api/v1/academic-years/<id>/activate/` | Set active academic year (D29) | `apps.academic` |
| | `POST` | `/api/v1/academic-years/<id>/archive/` | Archive academic year | `apps.academic` |
| **Classes & Batches** | `GET` | `/api/v1/classes/?class_type=...` | List classes or batches | `apps.academic` |
| | `POST` | `/api/v1/classes/` | Create class or batch | `apps.academic` |
| | `POST` | `/api/v1/classes/<id>/archive/` | Archive class or batch | `apps.academic` |
| **Holidays** | `GET` | `/api/v1/holidays/` | List holidays for tenant | `apps.academic` |
| | `POST` | `/api/v1/holidays/` | Create holiday | `apps.academic` |
| | `DELETE` | `/api/v1/holidays/<id>/` | Delete holiday | `apps.academic` |
| **Enrollments** | `GET` | `/api/v1/enrollments/` | List student enrollments | `apps.academic` |
| | `POST` | `/api/v1/enrollments/` | Enroll student in class | `apps.academic` |
| | `POST` | `/api/v1/enrollments/<id>/promote/` | Single student promotion | `apps.academic` |
| | `POST` | `/api/v1/enrollments/bulk-promote/` | Bulk promote students | `apps.academic` |
| | `POST` | `/api/v1/enrollments/<id>/withdraw/` | Withdraw enrollment | `apps.academic` |
| **Faculty Roster** | `GET` | `/api/v1/institutions/<id>/memberships/?role=TEACHER` | List verified teacher memberships | `apps.institutions` |

---

## 2. Invariant: DEC-05 Section UI Shielding

Per approved **Decision DEC-05**:
- Release One forbids exposing section management to users. Section fields, badges, and chips are completely hidden from all UI components and forms.
- In `frontend/src/components/features/classes-workflow.tsx`:
  - Removed all section badge chips, section input tags, and section management controls.
  - Replaced section display with class capacity, grade level, and active enrollment counters.
  - Section models remain in backend schema (`apps.academic.models.Section`) strictly for future-compatible database relationships.

---

## 3. Fixture-Backed Boundaries (Unbuilt Backend Modules)

The following domains remain unbuilt on the backend and are intentionally fixture-driven:
1. **Student Demographic CRUD (`OCE-38`)**: Full student profile creation, guardian contacts, and demographic fields remain unbuilt on the backend. `StudentsWorkflow` combines live enrollment status (`academicService.getEnrollments()`) with fixture demographic records (`SAMPLE_STUDENTS`).
2. **Teacher Subject Specialization & Course Assignment (`OCE-39`)**: Teacher subject tags, workload assignments, and timetable links remain unbuilt on the backend. `TeachersWorkflow` queries live teacher memberships (`academicService.getInstitutionMemberships()`) for names, email, and phone numbers, pairing them with fixture subject assignments (`SAMPLE_TEACHERS`).

No unapproved backend endpoints are invented or mocked on the backend.

---

## 4. Workflows & State Synchronization

Each workflow component implements an optimistic UI pattern paired with asynchronous backend synchronization:

1. **`AcademicWorkflow` (`frontend/src/components/features/academic-workflow.tsx`)**:
   - Queries `academicService.getAcademicYears()` and `academicService.getHolidays()` on mount.
   - Activates academic year via `academicService.activateAcademicYear(id)` (satisfying D29 single-active-year rule).
   - Archives past academic years via `academicService.archiveAcademicYear(id)`.
   - Adds/removes holidays with instant UI response and backend persistence.

2. **`ClassesWorkflow` & `BatchesWorkflow` (`frontend/src/components/features/classes-workflow.tsx`, `batches-workflow.tsx`)**:
   - Queries `academicService.getClasses({ class_type: 'CLASS_GRADE' })` for schools.
   - Queries `academicService.getClasses({ class_type: 'COACHING_BATCH' })` for coaching centers.
   - Supports creating classes/batches and archiving them with confirmation.

3. **`StudentsWorkflow` (`frontend/src/components/features/students-workflow.tsx`)**:
   - Enriches student table with live enrollment records (`academicService.getEnrollments()`).
   - Supports single student promotion dialog (`academicService.promoteStudent(id, targetClassId, rollNumber)`).
   - Supports bulk promotion dialog with multi-selection (`academicService.bulkPromote(studentIds, targetClassId)`).
   - Supports enrollment withdrawal (`academicService.withdrawStudent(id, reason)`).

4. **`TeachersWorkflow` (`frontend/src/components/features/teachers-workflow.tsx`)**:
   - Queries verified teacher memberships from `academicService.getInstitutionMemberships(institutionId, 'TEACHER')`.
   - Merges verified faculty users with localized specialization fixtures.

---

## 5. Verification & Quality Gates

All automated verification commands pass with zero errors:

| Check | Tool / Command | Result |
| :--- | :--- | :--- |
| **Academic Service Unit Tests** | `pnpm test src/tests/api/academic-service.test.ts` | 18/18 passed |
| **API Endpoints Contract Tests** | `pnpm test src/tests/api/api-endpoints.test.ts` | 4/4 passed |
| **Feature Workflows & DEC-05** | `pnpm test src/tests/components/feature-workflows.test.tsx` | 24/24 passed |
| **Full Vitest Suite** | `pnpm test` | 317/317 passed (24 files) |
| **Accessibility (WCAG 2.2 AA)** | `pnpm test src/tests/a11y/accessibility.test.tsx` | 51/51 passed (0 violations) |
| **TypeScript Strictness** | `pnpm type-check` (`tsc --noEmit`) | 0 errors |
| **Code Quality & Linting** | `pnpm lint` (`eslint .`) | 0 warnings, 0 errors |
| **Prettier Formatting** | `pnpm format` | All files compliant |
| **Next.js Production Build** | `pnpm build` | 22/22 static pages generated |
| **Backend System Checks** | `python manage.py check` | 0 issues |
| **Backend Migration Drift** | `python manage.py makemigrations --check --dry-run` | 0 drift |
| **Backend Academic Tests** | `pytest apps/academic/` | 43/43 passed |

