# Amar School — Notes, Documents, Feedback & Timetable Integration Specification (M7.5 / OCE-82)

## 1. Overview & Architectural Context

Milestone 7.5 (**OCE-82**) establishes the canonical frontend integration for private academic study notes and sensitive student records with the Django Private File Storage subsystem (M4.2 / **OCE-72**).

This implementation adheres to:
- **D04 (Roles and Permissions):** Section 5 & Section 6.4 (Restricted student documents: School-only; Head Teacher deletion gate; Authorized Staff upload/view; Teacher/Student exclusion).
- **D06 (Database Design):** Section 8.1 (`stored_files` metadata schema).
- **D15 (StorageService Abstraction):** Abstract storage interface with HMAC-signed and S3 presigned expiring URLs.
- **D23 (Private File Storage Subsystem):** Binary magic-byte validation, extension allowlists, tenant key isolation, and lifecycle purging.
- **D40 (Endpoint Availability Registry):** Distinguishes live `/api/v1` storage endpoints from pending backend M5 domains.
- **ADR D44:** Architectural decision governing frontend private file lifecycle and role boundaries.

---

## 2. API Contract & Availability Matrix

| Domain | Operation | Django API Route | Status | Authorization / Role Boundary |
| :--- | :--- | :--- | :---: | :--- |
| **Files** | Scoped List | `GET /api/v1/institutions/:id/files/?category=...` | `VERIFIED_AVAILABLE` | Role-filtered (`class_note`, `restricted_document`, `general`) |
| **Files** | Upload | `POST /api/v1/institutions/:id/files/upload/` | `VERIFIED_AVAILABLE` | Multipart form; magic bytes, SHA-256 hash, size limits |
| **Files** | Metadata | `GET /api/v1/institutions/:id/files/:id/` | `VERIFIED_AVAILABLE` | Active tenant membership + role category access |
| **Files** | Delete | `DELETE /api/v1/institutions/:id/files/:id/` | `VERIFIED_AVAILABLE` | Restricted docs: Head Teacher only; Notes: Head Teacher or Uploader |
| **Files** | Download URL | `GET /api/v1/institutions/:id/files/:id/download/` | `VERIFIED_AVAILABLE` | 15-minute expiring signed URL (HMAC in dev / S3 presigned in prod) |
| **Files** | Stream Media | `GET /api/v1/media/private/<path>` | `VERIFIED_AVAILABLE` | Direct HMAC verification view |
| **Feedback** | Observations | `GET /api/v1/feedback/observations/` | `PENDING_BACKEND_M5` | Retained as fixture-driven (`OCE-53`) |
| **Timetable** | Schedules | `GET /api/v1/timetables/` | `PENDING_BACKEND_M5` | Retained as fixture-driven (`OCE-57`) |

---

## 3. Security & Governance Invariants

1. **School-Only Restricted Document Archives:**
   - Restricted student documents (digital birth registrations, transfer certificates, parent NID scans, previous transcripts) are strictly restricted to School institutions per D04 Section 6.4.
   - Coaching Centers accessing the Documents route are met with an informative guidance notice explaining that archived identity records are not applicable to coaching centers.

2. **D04 Clerical Scoping & Deletion Gates:**
   - **Head Teacher (`HEAD_TEACHER`):** Full permissions (`STUDENT_DOCUMENT_VIEW`, `STUDENT_DOCUMENT_UPLOAD`, `STUDENT_DOCUMENT_DELETE`). Only role permitted to permanently delete student records (PERM-T014).
   - **Authorized Staff (`AUTHORIZED_STAFF`):** Permitted to view, download, and upload records (`STUDENT_DOCUMENT_VIEW`, `STUDENT_DOCUMENT_UPLOAD`). Deletion action is explicitly suppressed and rendered as a locked indicator (PERM-T012).
   - **Teachers & Students:** Prohibited from accessing restricted student archives (PERM-T013).

3. **Class Note Collaboration:**
   - Available to both Schools and Coaching Centers.
   - Teachers, Head Teachers, and Coaching Directors can upload and view study materials (`NOTE_CREATE`, `NOTE_VIEW`).
   - Students can view and download materials.
   - Deletion is permitted only to institution leadership (Head Teacher, Coaching Director) or the original authoring teacher.

4. **Zero Client Path Exposure:**
   - Raw backend storage keys (e.g. `institutions/1/class_note/...`) are never returned in public serializers or rendered in HTML markup.
   - All downloads go through server-authorized, 15-minute expiring signed links (`/download/`).

---

## 4. Verification Evidence

| Quality Dimension | Tool / Command | Result |
| :--- | :--- | :--- |
| **Unit & Contract Tests** | `pnpm test src/tests/api/document-service.test.ts` | 11/11 tests passed |
| **Component Integration Tests** | `pnpm test src/tests/components/documents-and-notes-integration.test.tsx` | 9/9 tests passed |
| **Complete Vitest Suite** | `pnpm test` | 353/353 tests passed (28 test files) |
| **Accessibility (WCAG 2.2 AA)** | `axe-core` | 51/51 suites passed (0 violations) |
| **TypeScript Strict Typing** | `tsc --noEmit` | 0 errors |
| **ESLint** | `eslint .` | 0 warnings, 0 errors |
| **Prettier Formatting** | `prettier --check .` | 100% compliant |
| **Next.js Production Build** | `pnpm build` | 22/22 static pages generated successfully |
| **Backend System Check** | `python manage.py check` | 0 issues |
| **Backend Ruff Linter** | `ruff check backend/` | All checks passed |
| **Backend Storage Unit Tests** | `pytest apps/common/tests/test_storage.py` | 41/41 passed in 0.40s |
