# Amar School — Role, Permission, and Object-Level Authorization (M3.5 / OCE-67)

**Specification:** D04 — Roles and Permissions Matrix v1.0  
**Milestone:** M3 — Core Platform (Tenancy, Login, Permissions)  
**Status:** Implemented & Verified  

---

## 1. Purpose and Architecture Overview

This document specifies the server-side role, permission, and object-level authorization subsystem implemented in `apps/users/permissions.py`. In strict compliance with D04, server-side policies govern all access rights across tenant boundaries, membership roles, and academic objects.

Frontend visibility controls are treated purely as user interface ergonomics; they never serve as an authorization boundary.

---

## 2. Release-One Roles

Release One recognizes exactly five institution membership roles across two institution types:

| Role Code | Bangla Label | English Meaning | Permitted Institution Type | Scope & Authority |
| :--- | :--- | :--- | :--- | :--- |
| `STUDENT` | শিক্ষার্থী | Student | School & Coaching Center | Accesses own student academic records, attendance, published results, permitted class notes, and leave submissions. |
| `TEACHER` | শিক্ষক | Teacher | School & Coaching Center | Performs teaching workflows within authorized academic scope (assigned subjects/classes/periods). |
| `HEAD_TEACHER` | প্রধান শিক্ষক | Head Teacher | School only | Institutional leadership with administrative oversight, approval rights, exam configuration, and leave override. |
| `COACHING_DIRECTOR`| কোচিং পরিচালক | Coaching Director | Coaching Center only | Single administrative director managing solo coaching center operations. |
| `AUTHORIZED_STAFF` | অনুমোদিত কর্মী | Authorized Staff | School only | Limited staff role with confirmed rights to view/upload restricted documents and manage membership approvals. Deletion is prohibited. |

### Excluded Institution Roles (D04 Section 3.1)
The following roles are explicitly excluded from Release One:
- Assistant Head Teacher
- Parent / Guardian (guardians receive outbound SMS notifications only; no login accounts)
- Accountant
- General Platform Admin

---

## 3. Core Authorization Principles

| Principle ID | Principle | Implementation Guarantee |
| :--- | :--- | :--- |
| **AUTHZ-001** | **Deny by default** | Any action not explicitly granted by an active permission rule is denied. |
| **AUTHZ-002** | **Tenant isolation** | Every operation on an institution resource is validated against the user's active membership in `request.tenant`. Cross-tenant direct-object references are rejected immediately. |
| **AUTHZ-003** | **Role is membership-specific** | Roles attach strictly to an `InstitutionMembership`, never globally to a phone number. A single user may hold different roles across institutions. |
| **AUTHZ-004** | **Authentication != Authorization** | Valid JWT/session tokens do not grant institution access without selecting an institution where the user holds an active membership. |
| **AUTHZ-005** | **Server-side enforcement** | Permissions are evaluated on every HTTP request and object mutation in DRF permission classes and service functions. |
| **AUTHZ-006** | **Separate view and mutation rights** | Viewing analytics or a student performance graph does not grant permission to edit marks or modify records. |
| **AUTHZ-007** | **Scope checks accompany role checks** | Role checks are paired with academic scope validation (e.g., assigned class teacher, subject teacher, creator). |
| **AUTHZ-008** | **Auditable sensitive actions** | Overrides (e.g. Head Teacher leave override) and sensitive actions (e.g. document deletion, permission denials) emit structured audit logs. |
| **AUTHZ-009** | **No guardian accounts** | Guardians do not have credentials or login endpoints. |
| **AUTHZ-010** | **Platform plan control is isolated** | The platform owner plan management capability (`plan.manage`) is reserved strictly for superusers and isolated from institution roles. |

---

## 4. Role Capability Matrix (D04 Section 5)

| Capability / Permission Key | Student | Teacher | Head Teacher | Coaching Director | Authorized Staff |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `student.record.view` | Own only | Scoped | School-wide | Coaching-wide | Denied (OPEN) |
| `student.academic_info.view` | Own only | N/A | School-wide | Coaching-wide | Denied (OPEN) |
| `student.performance_graph.view` | Own only | Scoped | Denied (OPEN)| Denied (OPEN) | Denied (OPEN) |
| `student.all_performance_graph.view` | Denied | Authorized | Denied (OPEN)| Denied (OPEN) | Denied |
| `attendance.view` | Own only | Scoped | School-wide | Coaching-wide | Denied (OPEN) |
| `attendance.record` | Denied | Scoped | Denied (OPEN)| Coaching-wide | Denied (OPEN) |
| `leave.student.submit` | Own only | N/A | N/A | N/A | N/A |
| `leave.student.decide` | Denied | Assigned Class Teacher | Head Teacher Override | Denied (OPEN) | Denied |
| `leave.teacher.submit` | N/A | Own only | N/A | N/A | N/A |
| `leave.teacher.decide` | Denied | Denied | Yes (excluding own) | Denied (OPEN) | Denied |
| `exam.create` | Denied | Scoped | Denied (OPEN)| Coaching-wide | Denied |
| `exam.marks.enter` | Denied | Scoped | Denied (OPEN)| Coaching-wide | Denied |
| `exam.config` | Denied | Denied | School-wide | Denied (OPEN) | Denied |
| `exam.approval.decide` | Denied | Denied | School-wide | Denied (OPEN) | Denied |
| `result.publish` | Denied | If approved / direct permitted | School-wide | Coaching-wide | Denied |
| `result.view_published` | Own only | Scoped | School-wide | Coaching-wide | Denied (OPEN) |
| `note.create` | Denied | Scoped | Denied (OPEN)| Coaching-wide | Denied (OPEN) |
| `note.view` | Scoped | Scoped | School-wide | Coaching-wide | Denied (OPEN) |
| `student_document.view` | Denied (OPEN)| Denied (OPEN)| School-wide | Denied (OPEN) | Yes |
| `student_document.upload` | Denied | Denied (OPEN)| School-wide | Denied (OPEN) | Yes |
| `student_document.delete` | Denied | Denied | School-wide | Denied (OPEN) | Denied |
| `feedback.teacher.submit` | Own only | N/A | N/A | N/A | N/A |
| `class_quality_review.create`| Denied | Denied | School-wide | Denied (N/A) | Denied |
| `ai.tools.use` | Denied | Premium Entitlement | Premium Entitlement | Premium Entitlement | Denied |
| `membership.manage` | Denied | Denied | School-wide | Coaching-wide | School-wide |

---

## 5. Workflow-Specific Authorization Rules

### 5.1 Student Leave (D04 Section 6.1)
- **Submission:** A student may submit a leave application only for themselves.
- **Decision:** Routed to designated class teachers for the student's class. Any designated class teacher may decide.
- **Override:** The Head Teacher can override student leave decisions at any time. Overrides are recorded in audit logs (`leave.student.override`).
- **Isolation:** Non-designated teachers and other students are strictly denied access.

### 5.2 Teacher Leave (D04 Section 6.2)
- **Submission:** Teachers submit their own leave applications.
- **Decision:** The Head Teacher is the sole decision-maker.
- **Anti-Self-Approval (PERM-T008):** A Head Teacher cannot approve their own teacher leave application (`actor.id == leave.teacher_id` is strictly denied).

### 5.3 Exams & Results (D04 Section 6.3)
- **Publication Gate (PERM-T009):** If an exam requires Head Teacher approval (`approval_required=True`), a teacher cannot publish results until explicitly approved (`is_approved=True`).
- **Student Access (PERM-T010, PERM-T001):** Students cannot view unpublished results under any circumstance. Once published, students can view only their own results.

### 5.4 Restricted Student Documents (D04 Section 6.4)
- **Authorized Staff:** Permitted to view and upload restricted student documents. Deletion is strictly prohibited (PERM-T012).
- **Head Teacher:** Permitted to view, upload, and delete restricted student documents. Document deletion is recorded in audit logs (`student_document.deleted`, PERM-T014).
- **Teachers & Students:** Deletion is strictly prohibited (PERM-T013).

### 5.5 Plan Entitlements vs. Role Permissions (D04 Section 9)
Role permissions and subscription entitlements are evaluated independently:
1. User must hold the role permission.
2. Institution's assigned plan (`institution.settings["plan"]`) or explicit entitlements list must include the required capability (e.g., `ai_tools`).
3. If the plan lacks the entitlement (e.g. `BASIC` plan requesting AI question generation), the operation is denied even if the role permits it (PERM-T015).

---

## 6. DRF Permission Classes & Introspection API

### 6.1 Reusable DRF Permission Classes
- `IsActiveTenantMember`: Validates active membership in `request.tenant`.
- `HasInstitutionPermission`: Evaluates `has_institution_permission(user, permission, tenant, obj)`.
- `requires_permission(perm_key)`: Dynamic permission factory for DRF views.
- `requires_roles(*roles)`: Dynamic permission factory checking active roles.
- `CanDecideStudentLeave`: Object-level permission for student leave decisions and Head Teacher overrides.
- `CanDecideTeacherLeave`: Object-level permission enforcing teacher leave authority with self-approval denial.
- `CanPublishExamResult`: Object-level permission validating exam approval status prior to publication.
- `CanManageRestrictedDocument`: Method-dispatched document permission (`GET`=view, `POST`=upload, `DELETE`=delete).
- `IsSelfOrPrivileged`: Object-level ownership check for personal student records.

### 6.2 Permission Introspection API
- **Endpoint:** `GET /api/v1/auth/me/permissions/`
- **Authentication:** Bearer token or HttpOnly session cookie (`IsAuthenticated`).
- **Headers:** Optional `X-Institution-ID` to target a specific active membership.
- **Response Format:**
```json
{
  "institution_id": 1,
  "institution_name": "Agrani High School",
  "institution_type": "SCHOOL",
  "role": "TEACHER",
  "permissions": [
    "attendance.record",
    "attendance.view",
    "exam.create",
    "exam.marks.enter",
    "leave.student.decide",
    "leave.teacher.submit",
    "note.create",
    "note.view",
    "result.publish",
    "result.view_published",
    "student.all_performance_graph.view",
    "student.performance_graph.view",
    "student.record.view"
  ],
  "plan": "BASIC",
  "entitlements": [
    "email_notifications",
    "monthly_attendance_report",
    "push_notifications",
    "result_sms"
  ]
}
```

---

## 7. Verification & Test Case Coverage

The test suite in `apps/users/tests/test_permissions.py` (34 test cases) covers the complete specification:

| Test ID | Scenario | Verified Result |
| :--- | :--- | :--- |
| `PERM-T001` | Student A requests Student B's private record | Denied |
| `PERM-T002` | User from Institution A requests Institution B record | Denied |
| `PERM-T003` | Teacher views student performance graph within authorized scope | Allowed |
| `PERM-T004` | Teacher attempts to edit marks solely because of graph view | Denied |
| `PERM-T005` | Non-designated teacher attempts to decide student leave | Denied |
| `PERM-T006` | Designated class teacher decides student leave | Allowed |
| `PERM-T007` | Head Teacher overrides student leave decision | Allowed & Audited |
| `PERM-T008` | Teacher attempts to approve own leave | Denied |
| `PERM-T009` | Teacher publishes unapproved exam requiring approval | Denied |
| `PERM-T010` | Student attempts to view unpublished result | Denied |
| `PERM-T011` | Authorized Staff views or uploads restricted document | Allowed |
| `PERM-T012` | Authorized Staff attempts to delete restricted document | Denied |
| `PERM-T013` | Teacher attempts to delete restricted document | Denied |
| `PERM-T014` | Head Teacher deletes restricted document | Allowed & Audited |
| `PERM-T015` | Basic plan institution requests Premium-only AI operation | Denied |
| `PERM-T016` | User switches institution context | Role & Scope Recomputed |
| `PERM-T017` | Suspended or revoked membership attempts access | Denied |
| `PERM-T018` | Client forges role or institution header | Ignored; Server Authority |
| `PERM-T019` | User guesses private file URL from another institution | Denied |
| `PERM-T020` | Coaching Director accesses coaching center workflows | Verified against coaching matrix |
