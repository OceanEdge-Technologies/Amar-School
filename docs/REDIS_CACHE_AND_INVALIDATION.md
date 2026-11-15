# Redis Cache Layer and Invalidation Contracts (M4.5, OCE-75)

**Authority:** D14, D04, D06, D17, PRD Section 4, 10, NFR-003, NFR-007, SEC-001, SEC-006  
**Status:** Approved & Implemented  
**Date:** 2026-11-15  

---

## 1. Overview & Dual-Role Topology (D14)

Amar School implements a strictly separated dual-role Redis topology:

1. **Redis Task Broker (`redis_broker` on port 6379)**:
   - Dedicated Celery message broker and result backend.
   - Configuration: `maxmemory-policy noeviction`, persistence enabled (`--appendonly yes --save 60 1`).
   - Tasks must **never** be dropped or evicted under memory pressure.

2. **Redis Application Cache (`redis_cache` on port 6380)**:
   - Dedicated cache, throttle, and rate-limiting store.
   - Configuration: `maxmemory 256mb`, `maxmemory-policy allkeys-lru`.
   - Keys are automatically evicted according to Least Recently Used (LRU) semantics when the memory cap is reached.

```
                      +-----------------------------+
                      |   Django Application Pods   |
                      +--------------+--------------+
                                     |
               +---------------------+---------------------+
               |                                           |
               v (port 6379)                               v (port 6380)
   +-----------------------+                   +-----------------------+
   |     redis_broker      |                   |      redis_cache      |
   | - Celery task queues  |                   | - Application cache   |
   | - noeviction policy   |                   | - 256MB allkeys-lru   |
   | - AOF/RDB persistence |                   | - Rate limits/lockouts|
   +-----------------------+                   +-----------------------+
```

---

## 2. Multi-Tenant Key Schema (D14)

All cache keys adhere strictly to the D14 multi-tenant namespacing contract:

$$\text{Key} = \text{as}:\{\text{env}\}:\{\text{tenant\_id} \mid \text{global}\}:\{\text{domain}\}:\{\text{identifier}\}$$

### Components

| Segment | Description | Examples |
| :--- | :--- | :--- |
| `as` | Project prefix | `as` |
| `{env}` | Deployment environment | `dev`, `test`, `staging`, `production` |
| `{tenant_id \| global}` | Integer tenant ID or `global` | `10`, `45`, `global` |
| `{domain}` | Logical application domain | `academics`, `students`, `institutions`, `system`, `auth` |
| `{identifier}` | Specific entity or query slug | `periods`, `summary_101`, `lockout:01711...` |

### Key Generation Helper

```python
from apps.common.cache import build_tenant_cache_key

# Explicit tenant scoping
key = build_tenant_cache_key("academics", "periods", tenant_id=12)
# Output: as:production:12:academics:periods

# Automatic context resolution (via thread-local tenant_context)
with tenant_context(45):
    key = build_tenant_cache_key("students", "summary_101")
    # Output: as:production:45:students:summary_101

# Global unscoped key
key = build_tenant_cache_key("system", "health", tenant_id=None)
# Output: as:production:global:system:health
```

---

## 3. Standardized TTL Conventions

To prevent stale cache retention and memory bloat, standardized TTL constants are enforced:

| Constant | Duration | Usage |
| :--- | :--- | :--- |
| `TTL_VERY_SHORT` | 60s (1 min) | Security attempt counters, temporary lockouts, idempotency locks |
| `TTL_SHORT` | 300s (5 min) | Frequently refreshed lists, active session presence, real-time widgets |
| `TTL_MEDIUM` | 1800s (30 min) | User roles, tenant profile cache, permission matrices |
| `TTL_STANDARD` | 3600s (1 hour) | Subject catalogs, class definitions, academic years |
| `TTL_LONG` | 86400s (24 hours) | Academic calendars, national holidays, system configurations |
| `TTL_VERY_LONG` | 604800s (7 days) | Static reference tables, grading scales, educational board codes |

---

## 4. Ironclad Sensitive Data Protection

**Mandate (PRD SEC-001, SEC-006, OCE-75):**  
*Cache only approved non-sensitive data; never cache credentials, OTPs, PINs, or private document contents.*

### Enforcement Mechanisms

1. **Forbidden Domains**:
   Attempting to generate a key or cache under `credentials`, `password`, `otps`, `pins`, `secrets`, `private_documents`, or `private_files` raises `SensitiveDataCacheError` immediately.

2. **Prohibited Key Fragments**:
   Keys containing sensitive substrings (`password`, `plain_pin`, `pin_hash`, `otp_code`, `private_doc`, `private_file`) are rejected with `SensitiveDataCacheError`.

3. **Restricted Auth Domain**:
   Under the `auth` domain, only approved security rate-limiting prefixes (`lockout:`, `attempts:`, `throttle:`, `active_session:`) are permitted. These store only boolean states or integer counts—never credentials.

4. **Payload Inspection**:
   Dictionaries containing sensitive keys (`password`, `pin`, `otp`, `token`, `secret`, `access_token`, `refresh_token`, `private_key`) or raw binary blobs (> 1KB) are rejected at runtime prior to serializing.

---

## 5. Invalidation Contracts

The `CacheService` exposes high-level, tenant-safe invalidation primitives:

```python
from apps.common.cache import cache_service

# 1. Invalidate a single key
cache_service.invalidate("academics", "periods", tenant_id=10)

# 2. Invalidate all keys for a specific domain within a tenant
cache_service.invalidate_domain("academics", tenant_id=10)

# 3. Invalidate ALL keys belonging to a tenant (e.g., on suspension or tenant deletion)
cache_service.invalidate_tenant(10)

# 4. Invalidate global domain entries
cache_service.invalidate_domain("institutions", tenant_id=None)
```

### Non-Blocking SCAN Execution

Pattern-based invalidation in production uses non-blocking Redis `SCAN` cursor iteration (`client.scan_iter(match=pattern, count=100)`) and batched deletions. It **never** uses blocking `KEYS *` commands, ensuring zero latency spikes for concurrent web requests.

---

## 6. Safe Degradation Guarantees

Redis is a transient cache; a Redis outage must **never** break core business transactions, database writes, or user requests.

| Operation | Healthy Behavior | Redis Outage Behavior |
| :--- | :--- | :--- |
| `get(key)` | Returns cached value | Returns `default` (e.g. `None`), logs `WARNING`, increments outage metric |
| `set(key, val)` | Stores value, returns `True` | Returns `False`, logs `WARNING`, increments outage metric |
| `delete(key)` | Deletes key, returns `True` | Returns `False`, logs `WARNING`, increments outage metric |
| `get_or_set(key, fn)` | Returns cached value | Evaluates `fn()`, returns fresh computation, continues seamlessly |
| Invalidation | Deletes matching keys | Returns `0`, logs `WARNING`, database write completes safely |

---

## 7. Observability & Health Probing

### Endpoints

- **Dedicated Cache Probe**: `GET /health/cache` and `GET /api/v1/health/cache/`
  - Performs live set/get/delete roundtrip on a micro-probe key.
  - Returns HTTP 200 with latency and stats when healthy:
    ```json
    {
      "status": "healthy",
      "service": "amar-school-backend",
      "check": "cache",
      "latency_ms": 3.46,
      "metrics": {
        "hits": 1420,
        "misses": 380,
        "sets": 410,
        "deletes": 95,
        "errors": 0,
        "outages": 0,
        "total_reads": 1800,
        "hit_ratio": 0.7889
      }
    }
    ```
  - Returns HTTP 503 if unreachable, without exposing connection strings or credentials.

- **Readiness Probe**: `GET /health/ready`
  - Inspects both PostgreSQL and Redis cache.
  - If Redis cache is down but PostgreSQL is up, returns HTTP 200 with `"cache": "degraded"`, maintaining pod readiness and preventing orchestrators from terminating functional web nodes.

### Management Command

Verify cache health and multi-tenant isolation via the CLI:

```bash
python manage.py check_cache [--strict]
```
