# Academic Structure, Academic Years, Classes, Coaching Batches, Holidays, and Enrollment History

**Document ID:** DOC-M5.1-ACADEMIC  
**Milestone:** Milestone 5 — Core Features (M5.1)  
**Issue:** [OCE-37](https://linear.app/oceanedge/issue/OCE-37/m51-institution-academic-structure)  
**Associated Decisions:** DEC-05, D01, D02, D04, D05, D06, D07, D29  

---

## 1. Executive Summary

Milestone 5.1 establishes the core structural foundation for schools and solo coaching centers on the Amar School platform. It introduces:
1. **Academic Year Lifecycle:** Complete tracking from `PLANNED` -> `ACTIVE` -> `COMPLETED` -> `ARCHIVED`, strictly enforcing the **single active academic year** invariant per tenant.
2. **Unified Class / Batch Architecture:** Support for school class/grade levels (`CLASS_GRADE`) and solo coaching center batches (`COACHING_BATCH`) with capacity tracking and soft archival (`is_active=False`).
3. **Future-Compatible Section Data Model:** Model exists in database schema (`Section`) for seamless future migration without database alterations. In accordance with **DEC-05**, section CRUD and endpoints are **not exposed** in Release One.
4. **Institution Holiday Calendars:** Customizable holiday and closure tracking (`NATIONAL`, `RELIGIOUS`, `INSTITUTIONAL`, `VACATION`, `EMERGENCY`) enabling attendance calculators to accurately distinguish holidays from unauthorized absences.
5. **Immutable Student Enrollment History:** Preserves permanent educational history across academic years. Promotion creates a **new** enrollment record linked to the previous one; prior classes, years, and roll numbers are **never erased or overwritten**.

---

## 2. Domain Models & Invariants

```
                      +-------------------+
                      |    Institution    |
                      +---------+---------+
                                |
             +------------------+------------------+
             |                                     |
   +---------v---------+                 +---------v---------+
   |   AcademicYear    |                 |   AcademicClass   |
   | - name            |                 | - name            |
   | - start/end dates |                 | - class_type      |
   | - is_active (UQ)  |                 | - is_active       |
   | - status          |                 +---------+---------+
   +---------+---------+                           |
             |                                     |
             +------------------+------------------+
                                |
                      +---------v---------+
                      |    Enrollment     |
                      | - student (User)  |
                      | - roll_number     |
                      | - status          |
                      | - previous_enr    |
                      +-------------------+
```

### 2.1 AcademicYear (`academic_years`)
- **Tenant Isolation:** Extends `TenantScopedModel` (`institution_id`).
- **Date Validity:** `CheckConstraint(condition=Q(end_date >= start_date))` and model `clean()` validation.
- **Single Active Year Invariant:** Partial unique constraint `unique_active_academic_year_per_institution` (`is_active=True`).
- **Atomic Activation:** `AcademicYearService.activate_academic_year()` transitions any existing active year to `COMPLETED` (`is_active=False`) and activates the requested year under a database lock.

### 2.2 AcademicClass (`academic_classes`)
- **Institution Type Mapping:**
  - `CLASS_GRADE`: Standard grades for Schools (e.g., "Class 6", "Class 10").
  - `COACHING_BATCH`: Specific study cohorts for Solo Coaching Centers (e.g., "HSC Physics Morning Batch").
- **Soft Archival:** Setting `is_active=False` archives a class without deleting historical enrollment links.

### 2.3 Section (`academic_sections`) — Future-Ready
- **DEC-05 Architectural Mandate:** Kept strictly at the database schema level.
- **Uniqueness:** Unique constraint on `(institution, class_grade, name)`.
- **Public API:** **No endpoints or CRUD exposed in Release One**.

### 2.4 Holiday (`academic_holidays`)
- **Classification:** `NATIONAL`, `RELIGIOUS`, `INSTITUTIONAL`, `VACATION`, `EMERGENCY`.
- **Range Constraints:** `CheckConstraint(condition=Q(end_date >= start_date))`.
- **Lookup Utility:** `HolidayService.is_holiday(institution, date)` for attendance evaluations.

### 2.5 Enrollment (`academic_enrollments`)
- **Membership Requirement:** Enrolling student must have an active `STUDENT` membership in the institution.
- **Active Uniqueness:** At most one active enrollment per student per academic year.
- **Roll Number Uniqueness:** Active roll numbers are unique per class and year (blank roll numbers permitted).
- **Promotion Invariant (DEC-05, D06 4.7, BR-AC-012):**
  - Marks previous enrollment `status = PROMOTED` and records `end_date`.
  - Creates a **brand-new** `Enrollment` record for the target class/year.
  - Links `previous_enrollment` to the old record.
  - Prior class, year, and roll number are **permanently preserved**.

---

## 3. REST API Specification

All endpoints are versioned under `/api/v1/` and support both tenant-header (`X-Institution-ID`) and URL-scoped paths (`/institutions/<institution_id>/...`).

### 3.1 Academic Years
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/academic-years/` | `academic_year.view` | List academic years (filter `is_active`, `status`) |
| `POST` | `/api/v1/academic-years/` | `academic_year.manage` | Create new academic year |
| `GET` | `/api/v1/academic-years/<id>/` | `academic_year.view` | Retrieve academic year details |
| `PATCH` | `/api/v1/academic-years/<id>/` | `academic_year.manage` | Update academic year details |
| `POST` | `/api/v1/academic-years/<id>/activate/` | `academic_year.manage` | Atomically activate year |
| `POST` | `/api/v1/academic-years/<id>/archive/` | `academic_year.manage` | Safely archive academic year |

### 3.2 Classes / Coaching Batches
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/classes/` | `class.view` | List classes / batches (filter `is_active`, `class_type`, `academic_year_id`) |
| `POST` | `/api/v1/classes/` | `class.manage` | Create class or coaching batch |
| `GET` | `/api/v1/classes/<id>/` | `class.view` | Retrieve class details |
| `PATCH` | `/api/v1/classes/<id>/` | `class.manage` | Update class details |
| `POST` | `/api/v1/classes/<id>/archive/` | `class.manage` | Soft-archive class/batch |

### 3.3 Holiday Calendar
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/holidays/` | `holiday.view` | List holidays (filter `academic_year_id`, `from_date`, `to_date`, `holiday_type`) |
| `POST` | `/api/v1/holidays/` | `holiday.manage` | Create holiday entry |
| `GET` | `/api/v1/holidays/<id>/` | `holiday.view` | Retrieve holiday details |
| `PATCH` | `/api/v1/holidays/<id>/` | `holiday.manage` | Update holiday |
| `DELETE`| `/api/v1/holidays/<id>/` | `holiday.manage` | Delete holiday |

### 3.4 Student Enrollments & Promotions
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/enrollments/` | `enrollment.view` | List enrollments (students scoped to own records) |
| `POST` | `/api/v1/enrollments/` | `enrollment.manage` | Enroll student into class and year |
| `GET` | `/api/v1/enrollments/<id>/` | `enrollment.view` | Retrieve enrollment record |
| `PATCH` | `/api/v1/enrollments/<id>/` | `enrollment.manage` | Update enrollment remarks or status |
| `POST` | `/api/v1/enrollments/<id>/promote/` | `enrollment.promote` | Promote student to next grade/batch |
| `POST` | `/api/v1/enrollments/bulk-promote/` | `enrollment.promote` | Bulk promote entire class cohort |
| `POST` | `/api/v1/enrollments/<id>/withdraw/`| `enrollment.manage` | Mark enrollment as WITHDRAWN |

---

## 4. Role Authorization Matrix

| Capability / Permission | Head Teacher | Coaching Director | Teacher | Authorized Staff | Student |
|---|---|---|---|---|---|
| `academic_year.view` | Allowed | Allowed | Allowed | Allowed | Allowed |
| `academic_year.manage` | Allowed | Allowed | Denied | Denied | Denied |
| `class.view` | Allowed | Allowed | Allowed | Allowed | Allowed |
| `class.manage` | Allowed | Allowed | Denied | Denied | Denied |
| `holiday.view` | Allowed | Allowed | Allowed | Allowed | Allowed |
| `holiday.manage` | Allowed | Allowed | Denied | Denied | Denied |
| `enrollment.view` | Allowed | Allowed | Allowed | Allowed | **Own Only** |
| `enrollment.manage` | Allowed | Allowed | Denied | Denied | Denied |
| `enrollment.promote` | Allowed | Allowed | Denied | Denied | Denied |

---

## 5. Audit Logging

Every lifecycle mutation generates structured audit records in the central append-only log:
- `academic_year.created`
- `academic_year.activated`
- `academic_year.archived`
- `academic_class.created`
- `academic_class.archived`
- `holiday.created`
- `enrollment.created`
- `enrollment.promoted`
- `enrollment.withdrawn`
