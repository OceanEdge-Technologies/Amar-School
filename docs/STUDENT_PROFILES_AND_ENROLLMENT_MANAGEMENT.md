# Student Profiles and Enrollment Management

**Document ID:** DOC-M5.2-STUDENTS  
**Milestone:** Milestone 5 — Core Features (M5.2 Recovery)  
**Issue:** [OCE-38](https://linear.app/oceanedge/issue/OCE-38/m52-student-profiles-and-enrollment-management)  
**Associated Decisions:** DEC-05, D01, D02, D04, D05, D06, D07, D29, D48  

---

## 1. Executive Summary

Milestone 5.2 establishes the canonical student identity, demographic profiling, and multi-tenant enrollment lifecycle for schools and solo coaching centers on the Amar School platform. It introduces:

1. **Tenant-Scoped Student Profile Domain (`apps.students`):** Every enrolled student is represented by an institution-specific `StudentProfile` record linked to their global authentication identity (`users.User`) and active institution membership (`users.InstitutionMembership`).
2. **Deterministic Multi-Tenant Uniqueness:** Ensures unique `student_id` (e.g., `STU-2026-0001`) per institution, while allowing the same ID across different institutions without collisions. Conditional unique constraints ensure that non-blank government/institutional `admission_number` values are unique within an institution while permitting blank entries.
3. **Synthetic Phone Identity Generation:** Primary/secondary students lacking a personal mobile device are automatically provisioned with a synthetic internal phone identity (`+88019xxxxxxxx`), ensuring seamless zero-credential user identity and membership without violating global unique phone constraints.
4. **DEC-05 Educational History Preservation:** Archiving a student (`is_archived=True`, `status=ARCHIVED`) strictly preserves all historical academic enrollments (`academic_enrollments`), previous roll numbers, grades, marks, and attendance records indefinitely.
5. **Guardian Relationship Linkage:** Automatic resolution and creation of `users.Guardian` contact records and `users.StudentGuardian` M:N links with SMS recipient controls (`can_receive_sms`).
6. **Structured Audit Event Logging:** Emits tamper-evident structured audit events (`student.create`, `student.update`, `student.archive`) via the central platform audit service.
7. **Canonical Frontend Integration:** Full end-to-end integration via typed `studentService`, promoting `STUDENTS_MANAGEMENT` to `VERIFIED_AVAILABLE` in the API endpoints registry and wiring the `StudentsWorkflow` UI with optimistic UI fallbacks.

---

## 2. Architecture & Data Model

```
                    +--------------------+
                    |    Institution     |
                    +---------+----------+
                              |
               +--------------+--------------+
               |                             |
      +--------v---------+          +--------v---------+
      |  StudentProfile  |          |  AcademicClass   |
      | - student_id(UQ) |          | - name           |
      | - admission_no   |          | - class_type     |
      | - demographics   |          +--------+---------+
      | - is_archived    |                   |
      +--------+---------+                   |
               |                             |
               +--------------+--------------+
                              |
                    +---------v----------+
                    |     Enrollment     |
                    | - student (User)   |
                    | - roll_number      |
                    | - status           |
                    | - academic_year    |
                    +--------------------+
```

### 2.1 Model Specification: `StudentProfile` (`student_profiles`)

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | UUID | Primary key (auto-generated) |
| `institution` | ForeignKey (`institutions.Institution`) | Tenant boundary enforcing strict multi-tenancy |
| `user` | ForeignKey (`users.User`) | Global user identity account |
| `membership` | ForeignKey (`users.InstitutionMembership`) | Membership record enforcing the `STUDENT` role |
| `student_id` | CharField(50) | Institution-scoped unique student code (e.g. `ST-2026-1001`) |
| `admission_number` | CharField(50) | Official registration/admission number (unique when non-blank) |
| `name_bn` | CharField(255) | Full student name in Bengali script |
| `name_en` | CharField(255) | Full student name in English script |
| `date_of_birth` | DateField | Validated date of birth (cannot be in the future) |
| `gender` | CharField(20) | `MALE`, `FEMALE`, `OTHER`, `UNSPECIFIED` |
| `blood_group` | CharField(10) | `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`, `UNKNOWN` |
| `emergency_contact`| CharField(30) | Emergency phone contact |
| `address` | TextField | Residential address |
| `status` | CharField(20) | `ACTIVE`, `INACTIVE`, `SUSPENDED`, `GRADUATED`, `WITHDRAWN`, `ARCHIVED` |
| `is_archived` | BooleanField | Flag indicating whether profile is archived |
| `archived_at` | DateTimeField | Timestamp of archival |
| `archived_reason` | TextField | Audit explanation for profile archival |
| `metadata` | JSONField | Extensible JSON metadata |

### 2.2 Relational Properties
- `profile.enrollments`: Historical enrollments ordered chronologically by academic year descending.
- `profile.active_enrollment`: Currently active enrollment in the institution.
- `profile.guardian_links`: Guardian contacts linked to the student with notification flags.

---

## 3. Role Authorization Matrix (D04 Governance)

| Action | Endpoint / Method | Allowed Roles | Enforcement Note |
| :--- | :--- | :--- | :--- |
| **List Students** | `GET /api/v1/students/` | Leadership, Staff, Teachers, Students | Students see **only** their own record (PERM-T001) |
| **View Detail** | `GET /api/v1/students/:id/` | Leadership, Staff, Teachers, Students | Students can only retrieve own profile; others get 403 |
| **Create Student** | `POST /api/v1/students/` | Head Teacher, Coaching Director, Staff | Teachers & Students get 403 Forbidden |
| **Update Student** | `PATCH /api/v1/students/:id/`| Head Teacher, Coaching Director, Staff | Teachers & Students get 403 Forbidden |
| **Archive Student**| `POST /api/v1/students/:id/archive/`| Head Teacher, Coaching Director, Staff | Teachers & Students get 403 Forbidden |

---

## 4. REST API Endpoints

All endpoints support either header-based tenant scoping (`X-Institution-ID: <id>`) or explicit URL scoping (`/api/v1/institutions/<institution_id>/students/*`).

### 4.1 List Student Profiles
- **Route:** `GET /api/v1/students/`
- **Query Parameters:**
  - `search`: Filter by Bangla name, English name, student ID, admission number, or roll number.
  - `class_grade`: Filter by class/batch UUID.
  - `academic_year`: Filter by academic year UUID.
  - `status`: Filter by lifecycle status.
  - `include_archived`: Set to `true` to include archived profiles (default `false`).
- **Response:** Paginated JSON envelope (`count`, `next`, `previous`, `results`).

### 4.2 Create Student Profile
- **Route:** `POST /api/v1/students/`
- **Payload:**
```json
{
  "student_id": "ST-2026-1001",
  "name_bn": "তানভীর হাসান",
  "name_en": "Tanvir Hasan",
  "admission_number": "ADM-2026-001",
  "phone_number": "+8801711100005",
  "date_of_birth": "2010-05-15",
  "gender": "MALE",
  "blood_group": "B+",
  "emergency_contact": "+8801711100008",
  "address": "Dhanmondi, Dhaka",
  "class_grade_id": "7b5ef092-23c2-48df-b5d1-ecb7b99c8531",
  "roll_number": "01",
  "guardian_name": "Abdul Hasan",
  "guardian_phone": "+8801711100008",
  "guardian_relationship": "FATHER"
}
```
- **Response:** `201 Created` with full student detail and active enrollment structure.

### 4.3 Safe Profile Archival
- **Route:** `POST /api/v1/students/:id/archive/`
- **Payload:**
```json
{
  "reason": "Graduated and transferred to college"
}
```
- **Response:** `200 OK` confirming archival while retaining historical enrollments intact.

---

## 5. Verification & Test Evidence

### Backend Test Coverage (`backend/apps/students/tests/`)
- **Model Tests (`test_models.py`):** 11 tests verifying tenant scoping, unique constraints on `student_id` and non-blank `admission_number`, validation against future DOB, cross-tenant mismatches, and historical enrollment retention.
- **Service Tests (`test_services.py`):** 8 tests verifying user identity resolution, synthetic phone creation, duplicate rejections, class placement, guardian linkage, and audit event emission.
- **API Tests (`test_api.py`):** 8 tests verifying list filtering, pagination, search, detail retrieval by UUID/code, partial updates, and archival filtering.
- **Permission Tests (`test_permissions.py`):** 5 tests verifying D04 role matrix (leadership write, teacher read-only, student self-only isolation).
- **Tenant Isolation Tests (`test_isolation.py`):** 5 tests verifying zero cross-tenant leaks, 404 on foreign student lookup, and prevention of cross-tenant class enrollments.
- **Total Backend Pytest Suite:** 37 passed in 1.60s (100% pass rate).

### Frontend Verification (`frontend/`)
- **Unit & Contract Suite:** 371 Vitest tests passing across 30 test files (100% pass rate).
- **TypeScript:** Strict typecheck (`tsc --noEmit`) passing with 0 errors.
- **Lint:** ESLint passing with 0 warnings/errors.
- **Formatting:** Prettier check passing with 100% compliant style.
- **Next.js Production Build:** `next build` successfully prerendered all 22 static routes.
