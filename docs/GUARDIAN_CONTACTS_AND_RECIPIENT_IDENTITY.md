# Guardian Contacts and Shared-Phone Recipient Identity (M3.6, OCE-68)

## 1. Overview & Architecture Rationale

In Bangladeshi educational institutions—both traditional formal schools and private coaching centers—communication with parents and guardians is predominantly conducted via SMS text broadcasts (attendance notifications, emergency alerts, exam results, and fee notices).

Under the project specifications:
- **BR-005 & AUTHZ-009:** In Release One, **guardians do NOT have login accounts, PINs, passwords, or authenticated web/mobile portals**. Guardians exist strictly as **contact records** managed by school administrators.
- **Shared-Phone & Household Dynamics:** In Bangladesh, households commonly share a single mobile handset across multiple family members. Multiple siblings attending the same or different educational institutions frequently share one parent's phone number, or both father and mother share one handset.
- **Recipient Identity:** A phone number **cannot and must not be assumed to uniquely identify a single student or individual**. Recipient resolution must return disambiguated tuples comprising student identity, guardian contact identity, relationship type, and notification preferences.

---

## 2. Bangladesh Shared-Phone & Sibling Scenarios

| Scenario | Description | System Handling |
| :--- | :--- | :--- |
| **Sibling Case A (Same Institution)** | Two or more siblings attend Dhaka Model High School and share their father's phone number (`+8801711223344`). | A single `Guardian` contact record is created. Two distinct `StudentGuardian` links are established (`student_one -> guardian` and `student_two -> guardian`). Querying by phone returns both siblings. |
| **Sibling Case B (Cross-Institution)** | Rahim attends Dhaka High School; his brother Karim attends Chittagong High School. Both use their father's phone number. | Each institution maintains its own tenant-scoped `Guardian` contact. Strict tenant scoping prevents queries in School A from seeing or leaking Karim's enrollment in School B. |
| **Shared Household Device** | Mother and Father share one family feature phone. | Two distinct `Guardian` contact records can exist with different names and relationship labels (`Father`, `Mother`) sharing the identical phone number. Phone numbers are non-unique. |
| **Teacher as Parent** | A teacher at the school also has a child enrolled as a student at the same school. | The teacher's `User` account (with credentials, PIN, and role permissions) is completely decoupled from their `Guardian` contact record. Modifying or deleting one never affects the other. |

---

## 3. Data Models & Relationships

Defined in `apps/users/models.py`:

### `Guardian` (Tenant-Scoped Contact)
```python
class Guardian(TenantScopedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey("institutions.Institution", on_delete=models.CASCADE)
    name = models.CharField(max_length=200, db_index=True)
    phone_number = models.CharField(max_length=20, db_index=True)  # E.164, non-unique
    relationship_label = models.CharField(max_length=50, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True, default="")
```
*Key Invariant:* `phone_number` is indexed alongside `institution` (`idx_guard_inst_phone`) and is explicitly **non-unique**.

### `StudentGuardian` (Tenant-Scoped M:N Link)
```python
class StudentGuardian(TenantScopedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey("institutions.Institution", on_delete=models.CASCADE)
    student = models.ForeignKey("users.User", on_delete=models.CASCADE, related_name="guardian_links")
    guardian = models.ForeignKey("users.Guardian", on_delete=models.CASCADE, related_name="student_links")
    relationship = models.CharField(max_length=32, choices=GuardianRelationship.choices, default=GuardianRelationship.LEGAL_GUARDIAN)
    relationship_label = models.CharField(max_length=50, blank=True, default="")
    is_primary = models.BooleanField(default=False)
    can_receive_sms = models.BooleanField(default=True)
```
*Key Invariant:* `unique_together = [["institution", "student", "guardian"]]`. Both `student` and `guardian` are validated in `clean()` to ensure they belong to `institution`.

---

## 4. Recipient Resolution Engine

Implemented in `apps/users/services.py`:

### Data Contract (`GuardianRecipient`)
```python
@dataclass
class GuardianRecipient:
    student_id: int
    student_name: str
    guardian_id: str
    guardian_name: str
    phone_number: str
    relationship: str
    relationship_label: str
    is_primary: bool
    can_receive_sms: bool
```

### Resolution Services
1. `resolve_guardian_recipients(institution_id, student_id, only_sms_eligible=True, primary_only=False)`
   - Resolves all active guardian contacts for a specific student.
   - If `primary_only=True`: Prioritizes the contact marked `is_primary=True`. If no contact is marked primary, safely falls back to the first active contact to prevent lost absence or emergency alerts.
   - If `only_sms_eligible=True`: Excludes contacts where `can_receive_sms=False`.
2. `resolve_students_for_guardian_phone(institution_id, phone_number)`
   - Normalizes the input phone number to E.164.
   - Resolves all students linked to that guardian phone number within the specified institution.
   - Prevents cross-school leaks: contacts sharing the phone in other schools are never exposed.
3. `resolve_all_guardian_recipients_for_students(institution_id, student_ids, primary_only=True, only_sms_eligible=True)`
   - High-performance batch resolver for bulk broadcast notifications (daily attendance sweeps, published exam result dispatches).
   - Executes in a single database query with `select_related("student", "guardian")` and returns `{student_id: [GuardianRecipient, ...]}`.

---

## 5. REST API Endpoints & Role Authorization

All endpoints are mounted under `/api/v1/institutions/<institution_id>/` and enforce tenant context resolution and server-side permissions:

| Method | Endpoint | Required Permission | Allowed Roles | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/institutions/<institution_id>/guardians/` | `guardian.view` | Head Teacher, Coaching Director, Staff, Teacher | List guardian contacts with `?search=`, `?phone=`, `?is_active=` filters. |
| `POST` | `/api/v1/institutions/<institution_id>/guardians/` | `guardian.manage` | Head Teacher, Coaching Director, Authorized Staff | Create a new guardian contact record. |
| `GET` | `/api/v1/institutions/<institution_id>/guardians/<uuid:id>/` | `guardian.view` | Head Teacher, Coaching Director, Staff, Teacher | Retrieve single guardian contact details. |
| `PATCH` | `/api/v1/institutions/<institution_id>/guardians/<uuid:id>/` | `guardian.manage` | Head Teacher, Coaching Director, Authorized Staff | Update guardian contact details (name, phone, email, notes, active). |
| `DELETE` | `/api/v1/institutions/<institution_id>/guardians/<uuid:id>/` | `guardian.manage` | Head Teacher, Coaching Director, Authorized Staff | Delete guardian contact (cascades unlinks). |
| `GET` | `/api/v1/institutions/<institution_id>/students/<int:student_id>/guardians/` | `guardian.view` | Head Teacher, Coaching Director, Staff, Teacher, Student (own only) | List guardian contacts linked to a student. |
| `POST` | `/api/v1/institutions/<institution_id>/students/<int:student_id>/guardians/` | `guardian.manage` | Head Teacher, Coaching Director, Authorized Staff | Link an existing guardian contact to a student. |
| `PATCH` | `/api/v1/institutions/<institution_id>/students/<int:student_id>/guardians/<uuid:guardian_id>/` | `guardian.manage` | Head Teacher, Coaching Director, Authorized Staff | Update link properties (`relationship`, `relationship_label`, `is_primary`, `can_receive_sms`). |
| `DELETE` | `/api/v1/institutions/<institution_id>/students/<int:student_id>/guardians/<uuid:guardian_id>/` | `guardian.manage` | Head Teacher, Coaching Director, Authorized Staff | Unlink student from guardian contact. |
| `GET` | `/api/v1/institutions/<institution_id>/guardians/lookup/?phone=<phone>` | `guardian.view` | Head Teacher, Coaching Director, Staff, Teacher | Look up all students and guardian relationships associated with a phone number. |

---

## 6. Structured Audit Logging

Audited via `apps/users/events.py` using structured logger `apps.users.audit`:
- `guardian.created`: Logged on guardian creation with `guardian_id`, `institution_id`, `guardian_name`, `phone_number`.
- `guardian.updated`: Logged on guardian updates with `updated_fields`.
- `guardian.deleted`: Logged on contact deletion.
- `student_guardian.linked`: Logged when a student is linked to a guardian, capturing `student_id`, `guardian_id`, `relationship`, `is_primary`, `can_receive_sms`.
- `student_guardian.unlinked`: Logged when a link is severed.

---

## 7. Quality Assurance & Verification

- **Automated Tests:** Comprehensive pytest test suite in `apps/users/tests/test_guardians.py` (16 dedicated test cases).
- **Test Categories:**
  - Contact separation and credential absence (AUTHZ-009, BR-005).
  - Sibling resolution and non-unique phone support.
  - Multi-guardian linking, primary contact toggling, and demotion.
  - Recipient resolution (single, batch, fallback, and SMS eligibility).
  - Cross-tenant rejection and isolation integrity.
  - Role-based authorization across Head Teacher, Authorized Staff, Teacher, and Student.
  - Audit logging verification with payload inspections.
- **Total Test Suite:** 331 tests passing across the entire repository.
- **Coverage:** 91.39% backend test coverage (exceeding >=85% threshold).
