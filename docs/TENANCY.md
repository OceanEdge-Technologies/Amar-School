# Amar School — Multi-Tenancy Architecture & Developer Contract (OCE-63)

**Milestone:** M3 — Core Platform (M3.1 / OCE-63)  
**Approved Architecture:** PRD Section 4, TEN-001 through TEN-009, DEC-03, D04, D06, D14  
**Last Updated:** 2026-11-14  

---

## 1. Overview & Principles

Amar School operates on a **Single Shared Database Multi-Tenant Architecture** (D03, TEN-001). All schools and solo coaching centers share a single PostgreSQL 16 database. Logical tenant boundaries are strictly isolated through software scoping, constraints, indexes, context managers, and server-side authorization enforcement.

### Tenancy Principles (TEN-001 to TEN-009)

| Requirement ID | Specification | Implementation in Backend |
| :--- | :--- | :--- |
| **TEN-001** | All institutions share one PostgreSQL database. | Single database connection (`default`) configured in Django settings. |
| **TEN-002** | The tenant table is `institutions`. | Defined in `apps.institutions.models.Institution` with `db_table = "institutions"`. |
| **TEN-003** | Each institution has a type: `SCHOOL` or `COACHING_CENTER`. | `institution_type` field using `InstitutionType` text choices. |
| **TEN-004** | Every tenant-owned table must contain `institution_id`. | `TenantScopedModel` abstract base class provides `institution` ForeignKey (`db_column="institution_id"`). |
| **TEN-005** | Application queries must be scoped centrally by institution. | `TenantManager` automatically filters queries by `get_current_tenant_id()`. |
| **TEN-006** | Cross-tenant data access must not occur through ordinary application logic. | Deny-by-default queries return `.none()`; cross-tenant write/delete attempts raise `CrossTenantAccessError` or `CrossTenantWriteError`. |
| **TEN-007** | Composite indexes should begin with `institution_id` where appropriate. | Enforced in `Meta.indexes` on all tenant-owned models. |
| **TEN-008** | Mandatory automated tests must verify cross-institution isolation. | Automated test suite in `apps/institutions/tests/test_isolation.py`. |
| **TEN-009** | Keep future sharding possible. | Strict partitioning keys (`institution_id`) on all business records allow straightforward database sharding or table partitioning in future releases. |

---

## 2. Core Components & Usage

### 2.1 The `Institution` Model
The tenant entity representing Schools and Solo Coaching Centers:

```python
from apps.institutions.models import Institution, InstitutionType, InstitutionStatus

school = Institution.objects.create(
    name="Dhaka Model High School",
    code="dmhs-01",
    institution_type=InstitutionType.SCHOOL,
    status=InstitutionStatus.ACTIVE,
    contact_phone="+8801711000001",
    contact_email="admin@dmhs.edu.bd",
    settings={"attendance_periods_per_day": 8},
)
```

### 2.2 Developing Tenant-Scoped Models
All future domain models that belong to an institution (e.g. students, teachers, classes, exams, attendance) **must** inherit from `TenantScopedModel`:

```python
from django.db import models
from apps.institutions.models import TenantScopedModel

class AcademicClass(TenantScopedModel):
    name = models.CharField(max_length=100)
    numeric_value = models.PositiveSmallIntegerField()

    class Meta:
        db_table = "academic_classes"
        indexes = [
            # TEN-007: Composite indexes begin with institution_id
            models.Index(fields=["institution", "numeric_value"], name="idx_ac_inst_num"),
        ]
```

### 2.3 Automatic Scoping & Managers
1. **`objects` (Default `TenantManager`):**
   - When an execution context has an active tenant, `Model.objects.all()` automatically appends `WHERE institution_id = <active_tenant_id>`.
   - When no tenant context is active, `Model.objects.all()` returns an empty queryset (`.none()`) to prevent unintentional cross-tenant data leaks.
2. **`unscoped()` / `all_objects` (System & Cross-Tenant Operations):**
   - For global administrative scripts or system reporting, use `Model.objects.unscoped()` or `Model.all_objects.all()`.
3. **Write Protection:**
   - Attempting to save a record with an mismatched `institution_id` while scoped to a tenant raises `CrossTenantWriteError`.
   - Attempting to delete another tenant's record raises `CrossTenantAccessError`.

### 2.4 Execution Context Management
Tenant scoping is managed using thread-safe and async-safe `contextvars`:

```python
from apps.institutions.context import tenant_context, get_current_tenant_id

with tenant_context(institution_id):
    # All queries within this block are strictly filtered to institution_id
    records = AcademicClass.objects.all()
    # Saves automatically associate with institution_id
    new_class = AcademicClass.objects.create(name="Class 8", numeric_value=8)
```

### 2.5 HTTP Request Tenant Resolution (`TenantMiddleware`)
`apps.institutions.middleware.TenantMiddleware`:
1. Inspects the incoming request for authenticated user memberships or `X-Institution-ID` headers.
2. Validates that the requested institution exists and is active (returns 404 for nonexistent, 403 for suspended).
3. Enforces server-side authorization: clients cannot supply arbitrary tenant IDs to view data they do not belong to.
4. Binds `request.tenant` and `request.tenant_id`.
5. Cleans up tenant context in a `finally` block to prevent thread contamination.
6. Returns `X-Institution-ID` in the response headers when scoped.

### 2.6 Background Task Context Propagation (Celery & Outbox)
1. **Celery Signals (`apps.institutions.signals`):**
   - `before_task_publish`: Injects the active `institution_id` into Celery task headers.
   - `task_prerun`: Restores the active `institution_id` in the worker process before execution.
   - `task_postrun`: Clears tenant context upon task completion.
2. **Transactional Outbox (`OutboxMessage`):**
   - Every `OutboxMessage` carries an `institution_id`.
   - The worker executes domain event handlers inside `with tenant_context(message.institution_id):`.

### 2.7 Multi-Tenant Redis Cache Keys (D14)
Adheres to the approved schema: `as:{env}:{tenant_id|global}:{domain}:{identifier}`.

```python
from apps.institutions.cache import build_tenant_cache_key

# Scoped cache key
key = build_tenant_cache_key("academics", "periods", tenant_id=10)
# Result: as:production:10:academics:periods

# Global cache key
key = build_tenant_cache_key("system", "health", tenant_id=None)
# Result: as:production:global:system:health
```

---

## 3. API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/institutions/` | List institutions (supports `?status=ACTIVE`, `?type=SCHOOL`). |
| `POST` | `/api/v1/institutions/` | Register a new institution tenant. |
| `GET` | `/api/v1/institutions/<id_or_code>/` | Retrieve institution details by integer ID or unique slug code. |
| `GET` | `/api/v1/institutions/current/` | Inspect the currently resolved tenant context for the caller. |
