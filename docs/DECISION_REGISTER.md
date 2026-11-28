# Amar School — Architecture Decision Register (ADR)

**Repository:** `Amar-School`  
**Current Milestone:** Milestone 5 — Core Features (M5.13 / OCE-49)  
**Last Updated:** 2026-11-19

---

## Project Owner Approval (M2.9 / OCE-95)

- **Approved By:** Project Owner
- **Approval Date:** 2026-11-14
- **Scope:** Milestone 2 Finalization (OCE-95 Foundation: Task Queues, Redis Topology, Storage, Outbox, and Zero-Cost Mocks)
- **Explicit Approvals:**
  - **D13 (Approved):** Celery for background task processing across dedicated priority queues.
  - **D14 (Approved):** Separate Redis roles for Celery broker (`noeviction`) and application cache (`allkeys-lru`).
  - **D15 (Approved):** Storage abstraction supporting local development (HMAC-signed URLs) and private S3-compatible production storage. Defer actual cloud provider selection (AWS S3, Cloudflare R2, MinIO, etc.) until deployment.
  - **D16 (Approved):** Transactional outbox pattern with background dispatch and periodic recovery sweeper.
  - **D17 (Approved):** Zero-cost local mocks for SMS, push notifications, and AI during development.
  - **Database Baseline (Re-affirmed):** Retain PostgreSQL 16 as the project's primary relational database with tenant scoping (`institution_id`).

---

## Index of Architecture Decisions

| Decision ID | Linear Issue | Title                                                                                                         | Status                 | Approval Date |
| :---------- | :----------- | :------------------------------------------------------------------------------------------------------------ | :--------------------- | :------------ |
| **D01**     | OCE-29       | Modular Monolith Architecture over Microservices                                                              | Approved               | 2026-11-14    |
| **D02**     | OCE-29       | Core Tech Stack: Python 3.12, Django 5.1+, DRF                                                                | Approved               | 2026-11-14    |
| **D03**     | OCE-31       | Single Shared PostgreSQL 16 with Centralized Tenant Scoping (`institution_id`)                                | Approved (Re-affirmed) | 2026-11-14    |
| **D04**     | OCE-29       | Redis as Cache, Broker, and Rate-Limiter Infrastructure                                                       | Approved               | 2026-11-14    |
| **D05**     | OCE-30       | 12-Factor App Environment Configuration and Secrets Validation                                                | Approved               | 2026-11-14    |
| **D06**     | OCE-31       | Spec-Driven Development: No Premature Domain Tables Before Scheduled Milestone                                | Approved               | 2026-11-14    |
| **D07**     | OCE-33       | Quality Assurance: Ruff Linting & Formatter, Pytest Coverage Threshold (>=85%)                                | Approved               | 2026-11-14    |
| **D08**     | OCE-34       | Structured Observability: Request-ID Tracing, Health Probes & Sensitive Data Redaction                        | Approved               | 2026-11-14    |
| **D09**     | OCE-29       | Containerized Multi-Service Local Development via Docker Compose                                              | Approved               | 2026-11-14    |
| **D10**     | OCE-32       | Automated GitHub Actions CI Matrix (Lint, Test-Migrations, Docker-Build)                                      | Approved               | 2026-11-14    |
| **D11**     | OCE-30       | Canonical Single Virtual Environment at `backend/.venv/`                                                      | Approved               | 2026-11-14    |
| **D12**     | OCE-35       | Branch Naming (`feature/<issue-key>-<desc>`) and Pull Request Workflow                                        | Approved               | 2026-11-14    |
| **D13**     | OCE-95       | Asynchronous Task Execution via Celery and Redis Broker                                                       | Approved               | 2026-11-14    |
| **D14**     | OCE-95       | Dual-Role Redis Topology & Multi-Tenant Key Namespacing                                                       | Approved               | 2026-11-14    |
| **D15**     | OCE-95       | StorageService Abstraction & Pre-Signed Private Object Retrieval (Cloud Selection Deferred)                   | Approved               | 2026-11-14    |
| **D16**     | OCE-95       | Hybrid Transactional Outbox Pattern for Zero Lost Jobs                                                        | Approved               | 2026-11-14    |
| **D17**     | OCE-95       | Zero-Cost Local Development Mocks (SMS, Push, Email, Storage, AI)                                             | Approved               | 2026-11-14    |
| **D18**     | OCE-67       | Server-Side Role, Permission, and Object-Level Authorization (D04 Matrix v1.0)                                | Approved               | 2026-11-15    |
| **D19**     | OCE-68       | Guardian Contacts, Shared-Phone Recipient Identity, and Absence of Login Accounts                             | Approved               | 2026-11-15    |
| **D20**     | OCE-69       | Central Append-Only Audit Log Storage, Immutability, and Payload Sanitization                                 | Approved               | 2026-11-15    |
| **D21**     | OCE-70       | Core Platform Security, Tenant Isolation, and Session Hardening Test Suite                                    | Approved               | 2026-11-15    |
| **D22**     | OCE-71       | Background Jobs, Scheduling and Retry Framework                                                               | Approved               | 2026-11-15    |
| **D23**     | OCE-72       | Private File Storage, Upload Validation, Pre-Signed URLs, and Lifecycle Purging                               | Approved               | 2026-11-15    |
| **D24**     | OCE-73       | SMS Gateway Adapter, Delivery Reliability, Encoding, and Rate Limiting                                        | Approved               | 2026-11-15    |
| **D25**     | OCE-74       | Push, Email, and In-App Notification Dispatch, Recipient Fan-Out, and Device Tokens                           | Approved               | 2026-11-15    |
| **D26**     | OCE-75       | Multi-Tenant Redis Cache Layer, Standardized TTLs, and Non-Blocking Invalidation Contracts                    | Approved               | 2026-11-15    |
| **D27**     | OCE-76       | Multi-Dimensional API Rate Limiting, Abuse-Protection Service, and Safe In-Memory Degradation                 | Approved               | 2026-11-15    |
| **D28**     | OCE-77       | Shared Services Observability, Operational Health, Queue Indicators, and Runbook                              | Approved               | 2026-11-15    |
| **D29**     | OCE-37       | Institution Academic Structure, Lifecycle Rules, Coaching Batches, Holidays, and Immutable Enrollment History | Approved               | 2026-11-16    |
| **D30**     | OCE-97       | Canonical Next.js App Router Frontend Architecture, Strict Typing, and Accessibility Foundations              | Approved               | 2026-11-16    |
| **D31**     | OCE-104      | Systematic Design Tokens, Multi-Role Visual Identity, and Accessible Typography Foundations                   | Approved               | 2026-11-16    |
| **D32**     | OCE-105      | Accessible Core Design-System Primitives and Component Foundations                                            | Approved               | 2026-11-16    |
| **D33**     | OCE-106      | Responsive Application Shell, Navigation Primitives, and Multi-Role Navigation Architecture                   | Approved               | 2026-11-16    |
| **D34**     | OCE-107      | Data-Dense Interaction Patterns, Table Scaffolding, and UI State Components                                   | Approved               | 2026-11-16    |
| **D35**     | OCE-99       | Authentication, OTP Verification, and Registration Approval UI Architecture                                   | Approved               | 2026-11-16    |
| **D36**     | OCE-100      | Role-Based Navigation, D04 Scoping Matrix, and Route Shell Architecture                                       | Approved               | 2026-11-16    |
| **D37**     | OCE-101      | Role-Specific Dashboards, Overview Experiences, and High-Fidelity Overview Architecture                       | Approved               | 2026-11-16    |
| **D38**     | OCE-102      | Release One Feature Screens and Workflows Architecture                                                        | Approved               | 2026-11-16    |
| **D39**     | OCE-103      | Milestone 6 Quality, Localization, Accessibility Sign-Off, and Milestone 7 Handover Gate                      | Approved               | 2026-11-16    |
| **D40**     | OCE-78       | Centralized Typed API Client, Structured Error Handling, and Backend Availability Registry                    | Approved               | 2026-11-16    |
| **D41**     | OCE-79       | Authentication, Session Lifecycle, Multi-Tenant Context, and In-Memory Token Architecture                     | Approved               | 2026-11-16    |
| **D42**     | OCE-80       | Academic, Student Enrollment, and Teacher Workflow Integration with Live APIs                                 | Approved               | 2026-11-16    |
| **D43**     | OCE-83       | Multi-Channel Notifications, SMS Outbox, Tenant Audit Logs, and Controlled AI Preview                         | Approved               | 2026-11-17    |
| **D44**     | OCE-82       | Notes, Documents, and Private File Storage Integration Architecture                                           | Approved               | 2026-11-17    |
| **D45**     | OCE-81       | Attendance, Leave, Exams, and Results Fixture-Driven Workflow Boundaries & D04 Governance                     | Approved               | 2026-11-17    |
| **D48**     | OCE-38       | Student Profiles, Demographic CRUD, Multi-Tenant Enrollment Isolation, and Frontend Integration               | Approved               | 2026-11-17    |
| **D49**     | OCE-39       | Teacher Profile Domain, Identity Linkage, and Membership-Authoritative Lifecycle                              | Approved               | 2026-11-19    |
| **D50**     | OCE-39       | Teacher-Record Permission Matrix, Subject Permissions, and Deny-by-Default Scope                              | Approved               | 2026-11-19    |
| **D51**     | OCE-39       | Assistant Head Teacher Representation via HEAD_TEACHER Membership and Designation                             | Approved               | 2026-11-19    |
| **D52**     | OCE-39       | Teacher, Subject, and Assignment Audit Event Catalogue                                                        | Approved               | 2026-11-19    |
| **D53**     | OCE-39       | Tenant-Scoped Subject Ownership and Teacher-Subject Assignment Rules                                          | Approved               | 2026-11-19    |
| **D54**     | OCE-39       | OCE-39 Teacher and Subject API Contract and Deferred Boundaries                                               | Approved               | 2026-11-19    |
| **D55**     | OCE-50       | Coaching Center Student Limit Remains Unset and Is Distinct from Unlimited                                    | Approved               | 2026-11-19    |
| **D56**     | OCE-50       | Basic and Standard Student Limits Are Hard Caps                                                               | Approved               | 2026-11-19    |
| **D57**     | OCE-50       | Student-Limit Enforcement, Downgrade and Lapse Behaviour                                                      | Approved               | 2026-11-19    |
| **D58**     | OCE-50       | Platform-Owner Identity and Plan-Control Authorization Boundary                                               | Approved               | 2026-11-19    |
| **D59**     | OCE-50       | No Per-Plan Storage or File-Upload Limits in Release One                                                     | Approved               | 2026-11-19    |
| **D60**     | OCE-50       | Backend Contract for Lower-Plan AI Access                                                                     | Approved               | 2026-11-19    |
| **D61**     | OCE-50       | Institution Subscription Entitlement Read Access                                                             | Approved               | 2026-11-19    |
| **D62**     | OCE-50       | Student Counting Definition for Plan Limits                                                                   | Approved               | 2026-11-19    |
| **D63**     | OCE-50       | Explicit Unlimited vs Unset Student-Limit Representation                                                      | Approved               | 2026-11-19    |
| **D64**     | OCE-50       | Plan Assignment Status and Immediate Effective Date                                                           | Approved               | 2026-11-19    |
| **D65**     | OCE-50       | In-Place Plan Editing Without Versioning                                                                      | Approved               | 2026-11-19    |
| **D66**     | OCE-50       | Server-Side Enforcement of Mandatory Plan Entitlements                                                       | Approved               | 2026-11-19    |
| **D67**     | OCE-47       | Class Note Domain, Academic Scope, and Author/Leadership Permissions                                          | Approved               | 2026-11-19    |
| **D68**     | OCE-48       | Restricted Student Document Metadata, School Scope and Access Matrix                                         | Approved               | 2026-11-19    |
| **D69**     | OCE-40       | Period-Wise Attendance Model, Correction History and Permission Boundary                                     | Approved               | 2026-11-19    |
| **D70**     | OCE-41       | Exam Setup Scope, Draft Lifecycle and Exam Permission Boundary                                               | Approved               | 2026-11-19    |
| **D71**     | OCE-42       | Marks Calculation, Approval Gate and Result Publication Policy                                               | Approved               | 2026-11-19    |
| **D72**     | OCE-46       | Leave Workflow, Interim Recipient Routing and Attendance Linkage Boundary                                    | Approved               | 2026-11-19    |
| **D73**     | OCE-57       | Timetable Assignments, Scoping and Leave-Routing Replacement                                                | Approved               | 2026-11-19    |
| **D74**     | OCE-53       | Student Teacher-Feedback Policy and Class-Quality Observation Workflow                                      | Approved               | 2026-11-19    |
| **D75**     | OCE-51       | Student CSV Import Columns, Validation and Atomic Commit Policy                                              | Approved               | 2026-11-19    |
| **D76**     | OCE-52       | Teacher CSV Import Columns, Account Linking and Atomic Commit Policy                                        | Approved               | 2026-11-19    |
| **D77**     | OCE-49       | Release One Reporting Metrics, Attendance Formula and Monthly Guardian Report Contract                      | Approved               | 2026-11-19    |
| **D78**     | OCE-148      | Class-Subject Curriculum, Multi-Teacher Eligibility and Timetable Time-Overlap Policy                        | Approved               | 2026-11-28    |
| **D79**     | OCE-149      | Plan-Based Private Storage Allowances and Upload Quota Enforcement                                          | Approved               | 2026-11-28    |

---

## Detailed Records: Milestone 3 Foundation (OCE-95)

### D13: Asynchronous Task Execution via Celery and Redis Broker

- **Context:** Slow external operations (guardian attendance SMS broadcasts, result publication notifications, bulk CSV parsing, AI note analysis) must never block synchronous HTTP requests (PRD NFR-009, 8.3).
- **Decision:** Adopt Celery with Redis as the message broker. Configure dedicated priority queues (`high_priority`, `default`, `bulk`, `batch`) and Celery Beat for periodic scheduled tasks.
- **Consequences:**
  - Standardized task decorators and failure-handling with exponential backoff.
  - Requires worker supervision in production and Docker Compose (`celery_worker` and `celery_beat`).
  - In unit tests (`pytest`), `CELERY_TASK_ALWAYS_EAGER = True` is used to maintain sub-second test execution without requiring a live broker.

### D14: Dual-Role Redis Topology & Multi-Tenant Key Namespacing

- **Context:** Redis serves both as a transient job broker (which must NEVER drop or evict tasks) and as an application cache / rate limiter (which requires LRU memory eviction when full).
- **Decision:**
  - In Docker Compose and production, provide isolated Redis service roles:
    - Broker (`redis_broker` on port 6379): `noeviction` policy, persistence enabled (AOF/RDB).
    - Cache & Throttles (`redis_cache` on port 6380): `maxmemory 256mb` and `allkeys-lru`.
  - Enforce a strict multi-tenant key schema: `as:{env}:{tenant_id|global}:{domain}:{identifier}`.
- **Consequences:** Eliminates the catastrophic risk of Celery tasks being dropped during cache memory pressure.

### D15: StorageService Abstraction & Pre-Signed Private Object Retrieval

- **Context:** Class notes and restricted student documents (birth registration, certificates) require secure, authorized storage. Public URLs are strictly prohibited (PRD FR-026, FR-029, FR-031, NFR-003).
- **Decision:**
  - Build an abstract `StorageService` interface.
  - In production, implement S3-compatible adapter utilizing time-limited (15-minute) pre-signed GET URLs. Downloads are offloaded directly to the storage provider, conserving the 8 GB host's CPU and bandwidth.
  - **Cloud Provider Deferral:** As approved by the project owner, the actual cloud provider selection (AWS S3, Cloudflare R2, MinIO, or Wasabi) is deferred until the deployment milestone. The `S3StorageAdapter` remains standard and compatible across all S3 APIs.
  - In development, implement `LocalStorageAdapter` serving private files from a protected directory through signed HMAC URLs.
- **Consequences:** Total provider portability (zero vendor lock-in) with enterprise-grade private document security.

### D16: Hybrid Transactional Outbox Pattern for Zero Lost Jobs

- **Context:** Publishing marks or saving attendance involves updating the database and sending SMS/push notifications. A dual-write hazard exists: database rollback after task dispatch creates phantom messages; broker failure after commit drops messages.
- **Decision:**
  - Implement an `OutboxMessage` model written in the same relational transaction as the business entity.
  - Use `transaction.on_commit()` to trigger immediate asynchronous Celery dispatch under normal conditions (sub-second delivery).
  - Use a periodic Celery Beat sweeper (running every 60s) to discover and dispatch any unfulfilled outbox entries caused by worker or process crashes.
- **Consequences:** Ironclad at-least-once delivery guarantee satisfying PRD NFR-007, NFR-008, and Gate G-009.

### D17: Zero-Cost Local Development Mocks

- **Context:** Developers must be able to run and test the complete platform locally without cloud subscriptions, paid API keys, or credit cards (PRD 10, DATA-004).
- **Decision:**
  - Implement pluggable provider interfaces (`BaseSMSProvider`, `BaseEmailProvider`, `BasePushProvider`, `BaseAIProvider`).
  - Provide zero-cost local mock adapters:
    - SMS: Console/Database mock with inspectable REST endpoint (`/api/v1/dev/messages/`) and delivery status simulation.
    - Email: Django console/locmem backend.
    - Push: Mock push logger.
    - Storage: Local protected disk adapter with signed tokens.
    - AI: Deterministic Bangla mock provider generating realistic multiple-choice questions and note analysis fixtures without external network requests.
- **Consequences:** 100% offline, zero-cloud-cost local development and deterministic CI testing.

---

## Detailed Records: Milestone 3 Core Platform (OCE-63)

### D03 & OCE-63: Centralized Multi-Tenancy Architecture, Scoping & Context Propagation

- **Context:** PRD Section 4 (TEN-001 through TEN-009) mandates a single shared PostgreSQL database for all institutions (Schools and Solo Coaching Centers). Multi-tenant isolation must be enforced centrally at the model and query layers, server-side authorization must govern tenant switching, and background Celery tasks must propagate active tenant context.
- **Decision:**
  - **Tenant Model:** Implemented `apps.institutions.models.Institution` with `db_table = "institutions"`, primary key `id` (matching `institution_id` across tenant models), `institution_type` (`SCHOOL`, `COACHING_CENTER`), status, slug code, and JSON settings.
  - **Scoping Abstraction:** Implemented `TenantScopedModel` with mandatory `institution` ForeignKey (`db_column="institution_id"`), default `TenantManager` filtering queries by `get_current_tenant_id()`, and deny-by-default behavior (empty queryset when unscoped) preventing accidental cross-tenant data leaks.
  - **Context Management:** Async- and thread-safe `contextvars` management via `tenant_context()`, `get_current_tenant_id()`, `set_current_tenant()`, and `clear_current_tenant()`.
  - **Server-Side Authorization:** `TenantMiddleware` extracts tenant from headers/memberships, validates existence/status, verifies user memberships, and cleans up thread context in `finally`.
  - **Background Task Context Propagation:** Registered Celery signal hooks (`before_task_publish`, `task_prerun`, `task_postrun`) and transactional outbox executor wrapping handlers in active `tenant_context`.
  - **Cache Key Namespacing:** Enforced D14 schema `as:{env}:{tenant_id|global}:{domain}:{identifier}` via `build_tenant_cache_key`.
- **Consequences:** Ironclad tenant isolation satisfying TEN-001 to TEN-009, with dedicated automated isolation test suite proving cross-institution isolation.

### DEC-02, DEC-07 & OCE-64: User Identity, Phone Identifiers, PIN Security & Memberships

- **Context:** PRD Section 7 (AUTH-001 through AUTH-007) mandates authentication using normalized phone numbers and securely hashed PINs. Plaintext PIN storage or logging is strictly prohibited. Identity must support multiple institution memberships with release-one roles (`STUDENT`, `TEACHER`, `HEAD_TEACHER`, `COACHING_DIRECTOR`, `AUTHORIZED_STAFF`), and must remain strictly decoupled from M5 domain profiles.
- **Decision:**
  - **Custom User Model:** Implemented `apps.users.models.User` (`AUTH_USER_MODEL = "users.User"`) with normalized Bangladeshi phone number (`+8801XXXXXXXXX`) as the unique `USERNAME_FIELD`.
  - **PIN Security (AUTH-004):** PINs (4-6 digits) validated against repetitive/sequential patterns and hashed using Django's salted cryptographic password hasher (PBKDF2/Argon2). Plaintext PINs are never stored or logged.
  - **Tenant-Scoped Memberships:** Implemented `InstitutionMembership(TenantScopedModel)` with `institution_id`, `role`, status, and unique composite constraint `("institution", "user", "role")` with composite indexes (TEN-007).
  - **Credential & Lifecycle Primitives:** Implemented `register_user`, `change_pin`, `reset_pin`, `update_account_status`, `add_institution_membership`, and `update_membership_status`.
  - **Audit Logging:** Emits structured audit logs (`apps.users.audit`) for all registration, PIN, status, and membership changes without sensitive data.
- **Consequences:** Robust, secure, multi-tenant user authentication and membership management matching PRD specifications.

### DEC-07 & OCE-65: OTP Verification Challenge Lifecycle and Registration Approval Gates

- **Context:** PRD Section 7 (AUTH-002, AUTH-003, AUTH-005) and DEC-07 require real SMS OTP challenges for registration and PIN change, abuse prevention (rate limits, lockout, cooldown, short expiry), zero plaintext secret storage or logging, and institutional approval gates for student/teacher registration.
- **Decision:**
  - **OTP Challenge Lifecycle:** Implemented `apps.users.models.OTPChallenge` with UUID primary keys, normalized phone binding, explicit purpose (`REGISTRATION`, `PIN_RESET`, `LOGIN`, `MEMBERSHIP_REQUEST`), cryptographically hashed OTP secret (`otp_hash`), attempt counter, and state transitions (`PENDING` -> `VERIFIED` / `EXPIRED` / `FAILED_MAX_ATTEMPTS` / `INVALIDATED`).
  - **Security & Replay Defense:** Verifying a challenge marks it `VERIFIED`, issues a single-use `verification_token`, and locks the challenge against replay attacks. Consuming the token during registration or PIN reset immediately invalidates the challenge.
  - **Lockout & Rate Limiting:** 60-second cooldown between OTP requests; 5-minute expiry window; lockout after 5 failed verification attempts (`FAILED_MAX_ATTEMPTS`) blocking subsequent attempts even with valid code.
  - **Provider-Neutral SMS Contract:** Dispatches OTPs via `apps.common.notifications` (`BaseSMSProvider`/`MockSMSProvider`); gateway failures safely invalidate challenges without disclosing secrets.
  - **Registration Approval Gate (DEC-07):** Self-registration requesting institution membership creates accounts in `PENDING` state. Approving (`/approve/`) or rejecting (`/reject/`) is restricted strictly to authorized institutional administrators (`HEAD_TEACHER`/`COACHING_DIRECTOR`/`AUTHORIZED_STAFF`) within active tenant scope.
- **Consequences:** Complete, secure OTP challenge lifecycle and tenant-isolated registration approval gates fulfilling PRD and DEC-07 requirements with zero vendor lock-in.

### DEC-07, D08 & OCE-66: Authentication, Session and Token Lifecycle

- **Context:** PRD Section 7 (AUTH-001, AUTH-005, AUTH-006), SEC-001 through SEC-006, and D08 mandate phone + PIN login, rate limiting and brute-force lockout, short-lived access credentials, refresh token rotation with replay attack mitigation, multi-device session support, and session invalidation on credential changes.
- **Decision:**
  - **Cryptographic Compact Tokens:** Implemented HMAC-SHA256 tokens (`apps.users.tokens`) with constant-time signature verification (`hmac.compare_digest`). Short-lived access tokens (15-minute expiry) and refresh tokens (7-day expiry).
  - **Session & Token Storage (`AuthSession`):** Persists only a SHA-256 hash (`token_hash`) of the refresh token secret, preventing credential recovery if the database is exposed. Supports multi-device logins (SEC-005) with dedicated token families (`family_id`).
  - **Refresh Token Rotation & Replay Attack Defense:** Every token refresh rotates the refresh token. Replaying an already-rotated or revoked token immediately revokes all active sessions in that `family_id` and logs an `auth.token.replay_detected` audit event.
  - **Brute-Force Lockout (SEC-006, AUTH-005):** Locks login for 30 minutes after 5 consecutive failed PIN attempts, tracked via Redis cache (`as:{env}:global:auth:lockout:{phone}`). Returns generic failure messages without leaking user existence.
  - **Security Invalidation Policy:** Changing or resetting PIN, or suspending/deactivating an account, revokes all active sessions for that user.
  - **Dual Transport & DRF Integration:** Implemented `TokenAuthentication` supporting `Authorization: Bearer <token>` and secure HttpOnly cookies (`SameSite=Lax`, `Secure` in prod). Integrated into `TenantMiddleware` to establish server-side authenticated tenant membership checks.
- **Consequences:** Production-grade authentication and session lifecycle fulfilling all PRD and D08 security invariants with zero third-party vendor lock-in.

### D18 & OCE-67: Role, Permission, and Object-Level Authorization Subsystem

- **Context:** PRD Section 3.1, 3.3, and D04 (Roles and Permissions Matrix v1.0) require centralized server-side authorization across five Release One roles (`STUDENT`, `TEACHER`, `HEAD_TEACHER`, `COACHING_DIRECTOR`, `AUTHORIZED_STAFF`). Operations must be protected by strict tenant isolation, role capabilities, academic scope, and object-level policies (leave decisions, exam publication gates, restricted documents, analytics).
- **Decision:**
  - **Explicit Permission Key Registry:** Implemented `PermissionKey` enum in `apps.users.permissions` covering academic views, attendance, leave submissions and decisions, exams, result publication, notes, documents, quality reviews, AI tools, and memberships.
  - **Deny-by-Default Central Policy:** Implemented `has_institution_permission()` strictly enforcing authentication, active account and membership status, tenant isolation, role-institution compatibility, plan entitlements, base role capabilities, and object-level workflow rules.
  - **Independent Plan Entitlements (D04 Section 9):** Entitlements (`ai_tools`, `immediate_absence_sms`, `result_sms`, etc.) are resolved independently of role permissions. Operations requiring plan capabilities (e.g. `ai.tools.use`) are denied if the institution's plan lacks the entitlement, regardless of role.
  - **Object-Level Workflow Contracts:**
    - _Student Leave (D04 6.1):_ Decided by assigned class teachers; Head Teacher can override at any time with structured audit logging. Non-designated teachers and other students are denied.
    - _Teacher Leave (D04 6.2):_ Solely decided by Head Teacher. Teacher approving own leave is strictly denied (`actor.id == leave.teacher_id`).
    - _Exams & Results (D04 6.3):_ Teacher cannot publish exams requiring approval until approved. Students cannot view unpublished results and can only view their own results.
    - _Restricted Documents (D04 6.4):_ Authorized Staff can view and upload; Head Teacher can view, upload, and delete (with audit logging). Teacher and student deletion is strictly prohibited.
    - _Analytics:_ Teacher student graph view does not grant marks-edit rights.
  - **Reusable DRF Permission Classes:** Provided `IsActiveTenantMember`, `HasInstitutionPermission`, `requires_permission()`, `requires_roles()`, `CanDecideStudentLeave`, `CanDecideTeacherLeave`, `CanPublishExamResult`, `CanManageRestrictedDocument`, and `IsSelfOrPrivileged`.
  - **Permission Introspection:** Added `GET /api/v1/auth/me/permissions/` returning active institution context, effective permissions, plan, and entitlements.
- **Consequences:** Ironclad, centralized server-side authorization satisfying D04 specifications and test cases PERM-T001 through PERM-T020 with 100% test coverage.

### D19 & OCE-68: Guardian Contacts, Shared-Phone Recipient Identity, and Absence of Login Accounts

- **Context:** PRD Section 3.1, 5.4, 6.2, BR-005, AUTHZ-009, and D06 Section 4.6 mandate that in Release One, guardians do NOT have login accounts, credentials, or authenticated portals. Instead, guardians are contact records maintained by school administrators for delivery of SMS, attendance alerts, and exam results. In Bangladesh, households commonly share a single feature phone or smartphone across multiple siblings attending the same or different schools, or multiple guardians (father, mother) share a family phone. A phone number must never be assumed to uniquely identify a single student or individual.
- **Decision:**
  - **Contact Separation (BR-005, AUTHZ-009):** Implemented `Guardian` as a `TenantScopedModel` without PINs, passwords, or authentication endpoints. If a school teacher or staff member is also a guardian to their child, their `User` account and `Guardian` contact record remain completely decoupled.
  - **Shared Phone & Non-Uniqueness:** `Guardian.phone_number` is normalized to E.164 (`+8801XXXXXXXXX`) but is explicitly NON-UNIQUE globally and per institution. Multiple guardians and students can share identical phone numbers.
  - **Student-Guardian Linkage (`StudentGuardian`):** Implemented `StudentGuardian` as a `TenantScopedModel` capturing M:N relationships between students and guardians within a school. Enforces cross-tenant validation (both student and guardian must belong to the same institution). Supports multiple guardians per student (e.g. Father, Mother, Uncle) and multiple students per guardian (siblings).
  - **Primary Contact & Notification Eligibility:** Each link carries an `is_primary` flag (with automatic demotion of other primary links for that student upon setting a new primary) and a `can_receive_sms` boolean to manage notification eligibility.
  - **Recipient Resolution Engine:** Implemented `resolve_guardian_recipients` (single student notification recipient resolution with primary prioritization, fallback, and SMS filtering), `resolve_students_for_guardian_phone` (multi-student disambiguation within tenant), and `resolve_all_guardian_recipients_for_students` (batch resolution for bulk messaging).
  - **Server-Side Authorization & REST APIs:** Exposes CRUD and lookup endpoints at `/api/v1/institutions/<institution_id>/guardians/`, `/students/<student_id>/guardians/`, and `/lookup/`. Secured with `PermissionKey.GUARDIAN_VIEW` and `PermissionKey.GUARDIAN_MANAGE`. Head Teachers, Coaching Directors, and Authorized Staff have full management rights; Teachers have view access; Students have view access restricted strictly to their own guardian contacts.
  - **Structured Audit Logging:** Emits `guardian.created`, `guardian.updated`, `guardian.deleted`, `student_guardian.linked`, and `student_guardian.unlinked` audit log entries.
- **Consequences:** Eliminates unauthorized guardian portal entry vectors, handles Bangladesh shared-phone realities natively, and establishes an airtight recipient resolution engine for future SMS notification broadcasts.

### D20 & OCE-69: Central Append-Only Audit Log Storage, Immutability, and Payload Sanitization

- **Context:** D06 (Database Design Section 13.3, 15, 16), D08 (Authentication & Security Section 9), and D04 (Roles Matrix Section 5) mandate a unified, append-only, tenant-isolated audit log foundation. Audit trails must capture actor, action code, target entity, timestamp, correlation request ID, source (`API`, `JOB`, `SYSTEM`), client IP address, user agent, and sanitized state diffs (`before_data`, `after_data`, `metadata`). In addition, raw credentials, PINs, OTPs, and authentication secrets must never be recorded in audit logs or databases.
- **Decision:**
  - **Append-Only Immutability:** Implemented `AuditEvent` in `apps.common.audit.models`. Overrode model `.save()`, `.delete()`, and `AuditEventQuerySet.update()` / `.delete()` to raise `PermissionDenied` on any attempt to update or delete audit events via the application or ORM.
  - **Tenant Scoping & Platform Scoping:** `AuditEvent.objects` enforces tenant context via `get_current_tenant_id()` with deny-by-default returning `.none()` when context is unset. `AuditEvent.objects.platform_events()` provides explicit access to platform-wide events (`institution_id = NULL`), which are strictly prevented from leaking into tenant queries.
  - **Recursive Secret Sanitization:** Implemented `sanitize_audit_payload` in `apps.common.audit.services`. Recursively scrubs payloads before persistence, replacing all keys matching credential/secret keywords (`password`, `pin`, `otp`, `secret`, `token`, `authorization`, `cookie`, `csrf`, etc.) with `"[REDACTED]"`.
  - **Role-Based Access Control (D04 Section 5):** Added `PermissionKey.AUDIT_VIEW = "audit.view"`. Granted strictly to `HEAD_TEACHER`, `COACHING_DIRECTOR`, and `AUTHORIZED_STAFF`. Denied to `TEACHER` and `STUDENT` (`403 Forbidden`).
  - **Tenant Audit REST API:** Implemented `GET /api/v1/institutions/<institution_id>/audit-logs/` with rich filtering (`action_code`, `entity_type`, `entity_id`, `actor_user_id`, `source`, `start_date`, `end_date`, `request_id`, `limit`, `offset`).
  - **Wire Security & Lifecycle Events:** Connected all 26 security, authentication, and lifecycle functions in `apps.users.events` to persist matching audit records via `record_audit_event()`.
  - **Open Retention Policy (OQ-PERM-007, SEC-OQ-010, DB-OQ-019):** In Release One, audit retention duration is documented as OPEN. Automated purging and truncation are omitted, preserving all historical records append-only without inventing unapproved retention schedules.
- **Consequences:** Establishes complete, tamper-resistant, tenant-isolated audit traceability across all modules with zero credential exposure and 100% test coverage.

### D21 & OCE-70: Core Platform Security, Tenant Isolation, and Session Hardening Test Suite

- **Context:** PRD Section 4 (Security, Isolation, and Compliance), TEN-004 through TEN-008, AUTH-001 through AUTH-006, AUTHZ-001 through AUTHZ-008, D08 (Authentication and Security Architecture), and D04 (Roles and Permissions Matrix v1.0) require automated, CI-enforced security test coverage proving cross-tenant CRUD isolation, privilege escalation defense, OTP abuse mitigation, session lifecycle integrity, and credential/log redaction.
- **Decision:**
  - **Reusable Multi-Tenant Security Topography (`backend/tests/security/fixtures.py`):** Configured `MultiTenantEnvironment` fixture spanning School A (`dhs-sec`), School B (`chg-sec`), Coaching Center C (`ac-sec`), 15+ specialized users across diverse roles (`Head Teacher`, `Teacher`, `Authorized Staff`, `Student`, `Coaching Director`, `Multi-Tenant User`, `Suspended User`, `Pending User`), guardian contact records, student-guardian linkages, audit events, and an authenticated API client helper (`client_for(user, institution)`).
  - **Cross-Tenant CRUD Isolation Suite (`test_cross_tenant_crud_isolation.py` - 16 tests):** Validated cross-tenant rejection across List, Detail, Create, Update, Delete operations for all tenant-scoped resources (`guardians`, `student-guardians`, `memberships`, `audit-logs`). Enforced server-side tenant context binding rejecting `X-Tenant-ID` header spoofing and URL institution mismatch. Verified ORM deny-by-default behavior returning empty querysets when tenant context is unset.
  - **Privilege Escalation & Role Boundaries Suite (`test_privilege_escalation_and_roles.py` - 16 tests):** Verified vertical and horizontal privilege escalation defenses (students denied guardian directories and other student records; teachers denied guardian management, membership approvals, institution audit logs, self-leave approvals, and restricted document deletion; authorized staff denied student document deletion and leave decisions). Enforced account status and membership state barriers (suspended users, pending memberships, and suspended memberships are rejected with 401/403). Verified institution type vs role compatibility matrix.
  - **OTP Abuse Defenses & Session Hardening Suite (`test_otp_abuse_and_session_security.py` - 9 tests):** Enforced OTP rate limits, resend cooldown windows, and max attempt lockouts (challenge invalidated after 5 failed attempts; correct code rejected thereafter). Enforced expired OTP rejection, replay attack rejection (verified code cannot be reused), and purpose binding (login OTP rejected for registration or password reset). Hardened token sessions: verified refresh token rotation, replay attack detection causing immediate revocation of all sessions in the token family (`TokenReplayError`), explicit logout session revocation, and security invalidation (PIN change/suspension revokes all active sessions).
  - **Credential Storage Security & Log Redaction Suite (`test_credential_and_log_redaction.py` - 6 tests):** Enforced that PINs and OTP codes are stored strictly as cryptographic one-way hashes with zero plaintext persistence. Verified serializers and API responses strictly omit `password`, `pin`, and credentials. Enforced that application loggers and structured logging `SensitiveDataFilter` redact credentials, raw PINs, OTP codes, and tokens.
- **Consequences:** Establishes a permanent, automated regression barrier of 47 CI-enforced security tests guaranteeing the multi-tenant security invariants, session lifecycle integrity, and credential safety of the Amar School platform.

### D23 & OCE-72: Private File Storage, Upload Validation, Pre-Signed URLs, and Lifecycle Purging

- **Context:** PRD FR-026, FR-029, FR-031, NFR-003, D06 (Database Design Section 8.1 `stored_files`), D04 (Roles and Permissions Section 6.4), D08 (Authentication and Security Section 7), and D15 require a provider-neutral, secure private file service for class notes and restricted student documents (birth registration, certificates). Public URLs and direct filesystem exposure are strictly prohibited. In addition, file uploads must undergo strict size, extension, and binary magic-byte validation, internal storage keys must never be exposed publicly, and access rights must enforce M3 tenant isolation and object-level permissions.
- **Decision:**
  - **Storage Architecture & Provider Neutrality (D15):** Maintained the abstract `BaseStorageService` contract with `LocalStorageAdapter` (using HMAC-SHA256 expiring URLs for local development and offline CI) and `S3StorageAdapter` (generating 15-minute expiring S3 pre-signed URLs for production). Cloud vendor selection remains deferred until production deployment.
  - **Strict Content Validation & Magic-Byte Verification (`apps.common.storage.validators`):**
    - File size limits: 5 MB for `restricted_document`, 10 MB for `class_note` and `general`.
    - Prohibited extension denylist: Executables and scripts (`.exe`, `.bat`, `.cmd`, `.sh`, `.py`, `.js`, `.php`, `.html`, `.svg`, `.jar`, `.msi`, etc.) are blocked immediately.
    - Permitted extensions: Documents (`.pdf`, `.docx`, `.doc`), Images (`.jpg`, `.jpeg`, `.png`, `.webp`), Data (`.xlsx`, `.csv`, `.txt`).
    - Binary magic byte validation: Validates raw binary header (`b"%PDF-"`, `b"\xff\xd8\xff"`, `b"\x89PNG\r\n\x1a\n"`, `b"PK\x03\x04"`, `b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"`, `RIFF...WEBP`), preventing disguised malicious executables or polyglots. Computes SHA-256 integrity hash across chunks.
    - Path traversal prevention: Sanitizes filename (`sanitize_filename`) removing `../`, `..\`, null bytes, and non-printable characters.
  - **Safe Storage Key Generation:** Keys follow format `institutions/<inst_id>/<category>/<YYYY>/<MM>/<uuid>_<filename>`, guaranteeing collision-free, opaque, tenant-scoped paths.
  - **Database Model & Migration (`StoredFile`):** Created `StoredFile` model inheriting from `TenantScopedModel` with soft-deletion support (`is_deleted`, `deleted_at`, `deleted_by`) in table `stored_files` (migration `0004_stored_files.py`). Internal `storage_key` is strictly excluded from public serializers and API responses.
  - **Role & Object-Level Access Control (D04 Section 6.4):**
    - Restricted student documents: Upload and View permitted for `HEAD_TEACHER` and `AUTHORIZED_STAFF`. Deletion is strictly permitted ONLY for `HEAD_TEACHER` (`AUTHORIZED_STAFF`, `TEACHER`, and `STUDENT` receive `403 Forbidden`).
    - Class notes: Upload permitted for `TEACHER` and `HEAD_TEACHER` (or `COACHING_DIRECTOR`). View permitted for `STUDENT`, `TEACHER`, `HEAD_TEACHER`, `COACHING_DIRECTOR`. Deletion permitted for Head Teacher or the uploader teacher.
  - **REST APIs (`apps.common.storage.views`):** Implemented `/api/v1/institutions/<institution_id>/files/` (list with role-based filtering), `/upload/` (multipart upload), `/<id>/` (metadata), `/<id>/` (soft delete), and `/<id>/download/` (presigned expiring URL generation).
  - **Structured Audit Logging:** Automatically logs `file.uploaded`, `file.download_url_generated`, and `file.deleted` events via `record_audit_event`.
  - **Lifecycle Purging Background Task:** Implemented `@shared_tenant_task` `cleanup_soft_deleted_files_task` running on the `bulk` queue to physically delete soft-deleted files older than the retention threshold (30 days).
- **Consequences:** Delivers a secure, cloud-agnostic, tenant-isolated private document infrastructure satisfying all functional and security requirements for academic attachments and restricted student records with 100% test coverage.

### D24 & OCE-73: SMS Gateway Adapter, Delivery Reliability, Encoding, and Rate Limiting

- **Context:** PRD Section 3.1, 5.4, 6.2, FR-003, FR-023, NFR-003, NFR-007, D08 (Authentication and Security Section 7, 9), D14, and D17 mandate a provider-neutral SMS gateway integration powering M3 authentication OTPs and M5 guardian broadcasts (attendance alerts, emergency notices, result publication). The system must normalize gateway responses and delivery statuses, compute billable parts across GSM-7 (160 chars) and UCS-2 Bangla (70 chars) encodings, prevent duplicate dispatch via idempotency keys, enforce rate limits against abuse, redact raw OTP codes from persistent logs, and handle asynchronous queueing and retries without premature commercial vendor lock-in.
- **Decision:**
  - **Provider Neutrality & Zero-Cost Mock Adapter (D17):** Implemented `BaseSMSProvider` interface with normalized `SMSDeliveryResult` (`success`, `message_id`, `status`, `provider`, `parts_count`, `cost_estimate`, `raw_response`, `error_code`, `error_message`). Provided `MockSMSProvider` with delivery outbox inspection, latency simulation, and configurable gateway failures. Deferred commercial provider selection (e.g. SSL Wireless, BulkSMS BD) to deployment sign-off.
  - **Encoding & Multipart Calculation (`apps.common.notifications.encoding`):** Built `calculate_sms_parts` analyzing text character sets. Messages strictly composed of GSM 03.38 characters use GSM-7 encoding (160 chars single / 153 chars multi-part). Any presence of non-GSM characters (such as Bengali Unicode script) automatically triggers UCS-2 encoding (70 chars single / 67 chars multi-part).
  - **Data Model & Tenant Scoping (`SMSMessage`):** Created `SMSMessage` model in table `sms_messages` (migration `0005_sms_messages.py`). Scoped strictly to `institution_id` for school-wide notices, while allowing `institution_id = NULL` for global platform authentication OTPs. Model manager enforces tenant isolation with deny-by-default returning empty querysets when tenant context is unset.
  - **Sensitive OTP Masking (AUTH-004, D08 Section 9):** Implemented `mask_sensitive_sms_content`. All OTP verification codes are masked to `******` prior to persistence in database fields or audit logs, guaranteeing that raw secrets are never readable at rest. The unmasked text is passed directly to the telco provider stream only.
  - **Idempotency & Deduplication:** Supported client or system `idempotency_key` deduplication. If a message with the same key and tenant exists in `DELIVERED`, `QUEUED`, or `PENDING` status, it returns the existing record immediately without re-dispatching to telco aggregators.
  - **Abuse Protection & Rate Limiting:** Enforced recipient rate limiting via Redis cache (`MAX_SMS_PER_RECIPIENT_HOURLY = 20`). Exceeding requests raise `SMSRateLimitExceededError` before gateway dispatch.
  - **Celery Asynchronous Tasks & Retries (M4.1):** Implemented `dispatch_sms_task` (with up to 3 exponential backoff retries on `notifications` queue) and `dispatch_bulk_sms_task` for batch broadcasts.
  - **Server-Side Authorization & REST APIs (`apps.common.notifications.views`):** Implemented `/api/v1/institutions/<institution_id>/sms/` (list/filter), `/<id>/` (detail), and `/send/` (dispatch). Access is restricted strictly to `HEAD_TEACHER`, `COACHING_DIRECTOR`, and `AUTHORIZED_STAFF`. Teachers and Students are rejected with `403 Forbidden`.
  - **Structured Audit Logging:** Dispatches emit `sms.dispatched`, `sms.failed`, and `sms.bulk_dispatched` audit events.
- **Consequences:** Provides an enterprise-grade, telecommunications-accurate, tenant-isolated SMS notification infrastructure ready for production aggregator plug-in with 100% test coverage.

### D25 & OCE-74: Push, Email, and In-App Notification Dispatch, Recipient Fan-Out, and Device Tokens

- **Context:** PRD Section 8.3, NFR-007, NFR-008, D13, D14, D17, and D18 mandate a provider-neutral multi-channel dispatch architecture across Push notifications, Transactional Emails, and In-App inbox alerts. The system must support recipient fan-out, asynchronous Celery execution, idempotency deduplication, client device token registration, personal inbox read-state tracking, and strict tenant and role boundaries without locking into commercial cloud aggregators prematurely.
- **Decision:**
  - **Provider Neutrality & Zero-Cost Development Mocks (D17):** Implemented `BasePushProvider` and `BaseEmailProvider` interfaces with standardized delivery result structures (`PushDeliveryResult`, `EmailDeliveryResult`). Provided `MockPushProvider` and `MockEmailProvider` with inspectable in-memory outboxes (`/api/v1/dev/messages/`) and configurable error simulations. Defer commercial push (FCM/APNS) and email (SendGrid/SES) provider selections until deployment.
  - **Data Models & Migration (`0006_push_email_inapp.py`):**
    - `DeviceToken` (`notification_device_tokens`): Stores push tokens for authenticated users with platform categorization (`ANDROID`, `IOS`, `WEB`), device names, unique user-token constraints, and active state flags.
    - `InAppNotification` (`in_app_notifications`): Stores user inbox alerts with read status (`is_read`, `read_at`), category (`ANNOUNCEMENT`, `ATTENDANCE`, `EXAM_RESULT`, `ACADEMIC`, `SYSTEM`, `EMERGENCY`), priority, and structured metadata. Strictly scoped to recipient user.
    - `NotificationDelivery` (`notification_deliveries`): Tracks channel delivery lifecycle (`PENDING`, `QUEUED`, `DELIVERED`, `FAILED`, `SKIPPED`), provider responses, retries, and errors with multi-tenant scoping and indexes.
  - **Recipient Fan-Out & Channel Decoupling:** Implemented `NotificationService.dispatch_notification`. Dispatches across multiple users and channels in a single call. If a recipient lacks an email address or active push device token, the delivery is gracefully marked as `SKIPPED` rather than failing the fan-out batch.
  - **Idempotency Deduplication:** Dispatch operations accept `idempotency_key` parameters namespaced per recipient and channel. Subsequent requests with identical keys return existing deliveries without duplicate transmission.
  - **Celery Asynchronous Tasks & Retries (M4.1):** Implemented `dispatch_email_task` and `dispatch_push_task` on the `notifications` queue with bounded backoff retries (up to 3 retries) and dead-letter capture.
  - **In-App Inbox & Device Token REST APIs:** Implemented `/api/v1/notifications/devices/` (POST register / reactivate, DELETE deactivate), `/api/v1/notifications/in-app/` (list/filter), `/<id>/read/` (mark read), `/mark-all-read/` (bulk read), and `/unread-count/` (badge count).
  - **Administrative Broadcast Permissions (D18):** Implemented `/api/v1/institutions/<institution_id>/notifications/dispatch/` and deliveries listing endpoints. Access is restricted strictly to `HEAD_TEACHER`, `COACHING_DIRECTOR`, and `AUTHORIZED_STAFF`. Students and Teachers are rejected with `403 Forbidden`.
  - **Structured Audit Logging:** Dispatches emit `notification.device_registered`, `notification.device_deactivated`, and `notification.fan_out_dispatched` audit events.
- **Consequences:** Delivers a complete, unified multi-channel alerting foundation for Amar School with 100% test coverage and zero cloud costs during local development.

### D26 & OCE-75: Multi-Tenant Redis Cache Layer, Standardized TTLs, and Non-Blocking Invalidation Contracts

- **Context:** PRD Section 4, 10, NFR-003, NFR-007, SEC-001, SEC-006, D14, and D17 mandate a dedicated multi-tenant Redis application caching infrastructure strictly separated from the Celery job broker. The platform requires multi-tenant key namespacing, centralized TTL conventions, non-blocking pattern invalidation, strict prohibitions against caching credentials, OTPs, PINs, or private documents, and safe degradation guaranteeing that Redis outages never break core writes, HTTP requests, or transactional operations.
- **Decision:**
  - **Multi-Tenant Key Schema (D14):** Enforced `as:{env}:{tenant_id|global}:{domain}:{identifier}` across all caching operations via `build_tenant_cache_key`. Tenant ID is resolved from the active thread-local context or explicit caller parameter, with unscoped entries assigned to `global`.
  - **Standardized TTL Conventions:** Enforced centralized TTL constants (`TTL_VERY_SHORT` = 60s, `TTL_SHORT` = 300s, `TTL_MEDIUM` = 1800s, `TTL_STANDARD` = 3600s, `TTL_LONG` = 86400s, `TTL_VERY_LONG` = 604800s).
  - **Ironclad Sensitive Data Protection:** Prohibited caching under sensitive domains (`credentials`, `password`, `otps`, `pins`, `secrets`, `private_documents`, `private_files`) or keys containing prohibited fragments. Prohibited payload dictionaries with sensitive credential fields or raw binary blobs (> 1KB) by raising `SensitiveDataCacheError`. Allowed security rate-limiting prefixes under the `auth` domain (`lockout:`, `attempts:`) which store only boolean or count indicators.
  - **Non-Blocking Invalidation Contracts:** Implemented `invalidate(domain, identifier, tenant_id)`, `invalidate_domain(domain, tenant_id)`, `invalidate_tenant(tenant_id)`, and `invalidate_pattern(pattern)`. Utilizes non-blocking Redis `SCAN` cursor iteration in production and dictionary matching in test environments.
  - **Safe Degradation Layer:** Handled Redis connection, timeout, and operational errors within `CacheService`. Outages log structured warnings, increment telemetry metrics, and fall back safely without raising exceptions or breaking primary database transactions.
  - **Decorators & Lifecycle Signals:** Provided `@cached_result` for service functions and `@cached_tenant_response` for DRF views (`X-Cache: HIT/MISS/BYPASS`). Provided automated signal hooks invalidating tenant caches upon `Institution` and `TenantScopedModel` changes.
  - **Observability & Diagnostics:** Added dedicated `/health/cache` and `/api/v1/health/cache/` probes with live latency and telemetry counters. Updated `/health/ready` to report cache health while preserving 200 OK readiness under safe degradation. Provided `python manage.py check_cache` management command.
- **Consequences:** Delivers a resilient, multi-tenant application caching architecture satisfying all PRD security and performance requirements with zero risk of dropping background jobs or caching private student data.

### D28 & OCE-77: Shared Services Observability, Operational Health, Queue Indicators, and Runbook

- **Context:** PRD Section 8, 10, NFR-007, SEC-001, D08, D14, D26, D27, and OCE-77 mandate comprehensive observability across all shared services (Celery background workers, Redis cache, Redis broker, private storage, SMS gateway, notification dispatch, rate limiting, transactional outbox, and dead-letter tasks). Probes must expose structured operational signals and latency without leaking internal secrets, connection URIs, database credentials, or server topology. Safe degradation guarantees that non-critical infrastructure degradation (cache/workers) never reports false-negative 503 failures when primary web readiness is intact.
- **Decision:**
  - **Component Probes (`apps/common/observability/probes.py`):** Implemented non-blocking, non-leaking health probes for `database` (PostgreSQL `SELECT 1;`), `broker` (Celery Redis port 6379 ping, routes, beat schedules), `workers` (Celery ping with masked `worker-N` hostnames, or eager in-process detection), `cache` (Redis port 6380 ping, hit/miss metrics, outage counts), `storage` (Storage adapter availability check without exposing filesystem paths), `sms` (gateway adapter check), `notifications` (multi-channel dispatcher check), and `ratelimit` (active fallback counters and degradation mode).
  - **Operational Metrics Collector (`apps/common/observability/collector.py`):** Implemented real-time counters for queue depths (`high_priority`, `default`, `bulk`, `batch` via Redis `llen`), transactional outbox backlog (`pending`, `processing`, `failed`, `delivered`), dead-letter task statistics (`unresolved`, `retrying`, `resolved`, `total`), SMS dispatches, notification deliveries, and active stored file counts.
  - **Configurable Alert Engine (`apps/common/observability/alerts.py`):** Evaluates live indicators against configurable thresholds (`DEFAULT_ALERT_THRESHOLDS` / `settings.SHARED_SERVICES_ALERT_THRESHOLDS`), generating warning and critical alert payloads for elevated queue depths, dead letters, outbox backlogs, and cache outages.
  - **Safe Degradation Layer (D14, D26, D27):** Evaluates overall health as `healthy`, `degraded`, or `unhealthy`. Primary database connectivity is the sole critical dependency triggering `503 Service Unavailable`. Impairment of cache, workers, or messaging adapters returns `200 OK` with status `degraded`, allowing core web requests and writes to proceed safely.
  - **Unified Endpoints & Correlation Tracing:** Wired `GET /health/services` and `GET /api/v1/health/services/` with `@never_cache` and `@require_GET`. Response headers preserve `X-Request-ID` correlation identifiers propagated across HTTP request, Celery task headers, outbox messages, and audit events.
  - **CLI Diagnostics:** Implemented `python manage.py check_shared_services` with `--json`, `--strict`, and `--no-metrics` flags, outputting ASCII formatted component tables and exit codes for CI/CD or container orchestrators.
- **Consequences:** Delivers a complete, unified operational observability and monitoring framework for Amar School shared services with 100% test coverage and zero secrets leakage.

### D29 & OCE-37: Institution Academic Structure, Lifecycle Rules, Coaching Batches, Holidays, and Immutable Enrollment History

- **Context:** PRD Section 3, 4, DEC-05, D01, D02, D04, D05, D06, D07, PRD Addendum v1.1, and OCE-37 mandate the core academic structure for both Schools and Solo Coaching Centers. The platform requires multi-tenant academic-year lifecycle management (enforcing a single active year per institution), class and batch structures (`CLASS_GRADE` vs `COACHING_BATCH`), institution-specific holiday calendars, and immutable student enrollment history. In accordance with DEC-05, sections are supported in the database data model for future readiness, but section management MUST NOT be exposed in Release One APIs or UI. Furthermore, student promotions must never erase or overwrite historical class and roll number records.
- **Decision:**
  - **Academic Year Lifecycle & Single Active Invariant (`AcademicYear`):** Scoped strictly to tenant via `TenantScopedModel`. Enforces `end_date >= start_date`, uniqueness on `(institution, name)`, and a partial unique database constraint ensuring exactly one active academic year per institution (`unique_active_academic_year_per_institution`). Implemented `activate()` which atomically deactivates and transitions any prior active year to `COMPLETED` under a transaction lock. Safe archival transitions years to `ARCHIVED` preserving historical references.
  - **Unified School Classes and Coaching Batches (`AcademicClass`):** Uses a shared table `academic_classes` with `class_type` differentiating `CLASS_GRADE` (for Schools) from `COACHING_BATCH` (for Solo Coaching Centers). Auto-detects institution type from tenant context. Soft archival via `is_active=False` preserves historical records without cascading deletes.
  - **Future-Ready Section Data Model (`Section`):** Model defined in DB with `(institution, class_grade, name)` unique constraint and foreign key links. In accordance with DEC-05 and OCE-37, section CRUD and endpoints are explicitly omitted from Release One public APIs.
  - **Institution Holiday Calendar (`Holiday`):** Implemented date-validated calendar closures (`end_date >= start_date`) categorizing holidays (`NATIONAL`, `RELIGIOUS`, `INSTITUTIONAL`, `VACATION`, `EMERGENCY`). Implemented `HolidayService.is_holiday()` for attendance calculation and absence differentiation.
  - **Immutable Enrollment History & Promotion Invariant (`Enrollment`):** Requires students to possess an active `STUDENT` membership within the institution. Uniqueness constraints enforce at most one active enrollment per student per academic year, and unique active roll numbers per class and year. Student promotions (`EnrollmentService.promote_student` / `EnrollmentPromoteView`) transition the existing enrollment to `PROMOTED` with `end_date`, and create a brand-new `Enrollment` record pointing to the prior record via `previous_enrollment`. The previous class, year, and roll number are never overwritten or erased. Implemented `bulk_promote_class` for cohort advancement and `withdraw_student` for withdrawal management.
  - **REST API Endpoints & Role Authorization:** Implemented versioned REST endpoints at `/api/v1/academic-years/`, `/api/v1/classes/`, `/api/v1/holidays/`, and `/api/v1/enrollments/` (with dual support for `/institutions/<institution_id>/...` routing). Enforced role-based permissions: `HEAD_TEACHER` and `COACHING_DIRECTOR` have full management and promotion control; `TEACHER` and `AUTHORIZED_STAFF` have view access; `STUDENT` has view access and can view only their own private enrollment history (cross-student enrollment viewing returns `403 Forbidden`).
  - **Structured Audit Logging:** Operations emit structured audit events (`academic_year.created`, `academic_year.activated`, `academic_year.archived`, `academic_class.created`, `academic_class.archived`, `holiday.created`, `enrollment.created`, `enrollment.promoted`, `enrollment.withdrawn`).
- **Consequences:** Delivers a complete, rock-solid academic foundation for Milestone 5 with 100% test pass rate, comprehensive cross-tenant isolation, immutable enrollment preservation, and zero architecture drift.

### D30 & OCE-97: Canonical Next.js App Router Frontend Architecture, Strict Typing, and Accessibility Foundations

- **Context:** Milestone 6 (Gate G4) and OCE-97 mandate building the complete, canonical Amar School frontend from scratch using Next.js, TypeScript, and Tailwind CSS. The frontend must support both Schools and Solo Coaching Centers across all six approved Release One roles, enforce a strict boundary between Milestone 6 UI implementation (using isolated typed fixtures) and Milestone 7 real API integration, prioritize Bangladesh-first usability and Bangla localization, and meet WCAG 2.2 AA accessibility standards.
- **Decision:**
  - **Framework & Directory Hierarchy:** Adopted Next.js 15 App Router located at `/frontend` alongside `/backend`. Standardized directory structure: `src/app/` (routes, layouts, loading, errors), `src/components/` (`ui/`, `layout/`, `feedback/`), `src/fixtures/` (isolated typed mock data), `src/lib/` (Zod-validated `env.ts`, `utils.ts`, `i18n/`), `src/types/` (`api.ts`, `roles.ts`, `institutions.ts`), and `src/tests/` (`setup.ts`, `components/`, `a11y/`, `i18n/`).
  - **Strict M6 / M7 Boundary:** Client-side fixtures in `src/fixtures/` strictly mirror D07 OpenAPI contracts. No premature API calls, hardcoded backend auth mocks, or server-side security bypasses. The Django backend remains the sole authority for tenant isolation and permissions.
  - **Package Management & Tooling:** Adopted `pnpm` v12 with frozen lockfiles, TypeScript 5.9 with strict type checking, and ESLint 9 Flat Config extending `next/core-web-vitals`.
  - **Tailwind CSS v4 & Accessibility:** Integrated `@tailwindcss/postcss`, emerald/slate design tokens, reduced-motion overrides (`@media (prefers-reduced-motion: reduce)`), and automated WCAG 2.2 AA accessibility testing via `axe-core`.
  - **Bangladesh-First Localization:** Built first-class bilingual dictionary system (`bn` and `en`) with Bengali system font fallbacks (`Noto Sans Bengali`, `Hind Siliguri`, `Kalpurush`).
  - **CI/CD Quality Gate:** Updated `.github/workflows/ci.yml` with the `frontend-quality` job executing lint, format, type-check, test, and production build checks.
- **Consequences:** Provides a clean, modern, accessible, and type-safe frontend baseline ready for subsequent Milestone 6 screen and workflow implementations.

### D31 & OCE-104: Systematic Design Tokens, Multi-Role Visual Identity, and Accessible Typography Foundations

- **Context:** Milestone 6.2.1 and OCE-104 mandate establishing the visual identity and design tokens for Amar School. The visual language must support all six approved Release One roles without assuming a single dashboard, enforce high text contrast and accessible touch targets for everyday Bangladeshi users, provide first-class Bengali typography with font fallbacks, and integrate seamlessly into Next.js 15, TypeScript, and Tailwind CSS v4.
- **Decision:**
  - **Color Palette Architecture:** Grounded in an Emerald brand scale (`#059669` primary) for schools, Teal accent scale (`#0d9488` / `#0f766e`) for solo coaching centers, and Slate neutral surface scale (`#f8fafc` background to `#0f172a` high-contrast text). Defined semantic status colors (`success`, `warning`, `danger`, `info`) with verified $\ge 4.5:1$ contrast ratios.
  - **Multi-Role Visual Accents:** Mapped distinct visual tokens across all six roles: `HEAD_TEACHER` (Deep Emerald `#047857`), `COACHING_DIRECTOR` (Deep Teal `#0f766e`), `ASSISTANT_HEAD_TEACHER` (Indigo `#4338ca`), `TEACHER` (Teal `#0d9488`), `AUTHORIZED_STAFF` (Amber `#b45309`), and `STUDENT` (Violet `#6d28d9`).
  - **Bengali Typography Stack:** Configured primary UI font stack with native Bengali fallbacks (`Noto Sans Bengali`, `Hind Siliguri`, `Kalpurush`, `system-ui`). Paired font sizes (`xs` 12px to `4xl` 36px) with strict line-heights to cleanly render complex Bengali conjuncts (যুক্তাক্ষর) and vowel marks (কার).
  - **Spacing & Touch Targets:** Established 4px grid base. Enforced a mandatory minimum 44px × 44px touch target on all interactive controls (`.touch-target`), vital for mobile teachers and staff.
  - **Radii, Elevation & Motion:** Standardized radii from `sm` (4px) to `full` (9999px). Defined 4-tier elevation shadow system. Standardized motion durations with strict reduced-motion suppression (`animation-duration: 0.01ms`).
  - **Integration & Validation:** Embedded design tokens in Tailwind v4 `@theme` block (`frontend/src/app/globals.css`), exported typed TypeScript constants (`frontend/src/lib/tokens/`), built an interactive live showcase (`frontend/src/components/ui/token-showcase.tsx`), and implemented 13 automated token tests and axe-core accessibility checks.
- **Consequences:** Provides an authoritative, type-safe, accessible, and cohesive visual foundation across all six Release One roles, completely eliminating arbitrary per-page styling.

### D32 & OCE-105: Canonical Accessible Core Component Library and Multi-Role UI Primitives

- **Context:** Milestone 6.2.2 and OCE-105 mandate building the production-quality accessible core component library for Amar School. The components must consume the established design tokens (`D31`), enforce WCAG 2.2 AA accessibility, satisfy a minimum 44px × 44px mobile touch target, support all six Release One roles, deliver Bangla-first bilingual support with Bengali numerals, and avoid bloated third-party component dependencies.
- **Decision:**
  - **Component Catalog:** Implemented 18 production-ready core UI primitives natively in React 19, TypeScript, and Tailwind CSS v4 without external component libraries: `Button`, `Input`, `Select`, `Checkbox`, `RadioGroup`, `Badge`, `Card`, `Alert`, `Tooltip`, `DropdownMenu`, `Tabs`, `Dialog`, `Drawer`, `Table`, `Pagination`, `Breadcrumb`, `StatusIndicator`, and `Toast`.
  - **Accessibility Standards:** Verified zero axe-core violations across all components. Enforced focus traps in overlays (`Dialog`, `Drawer`), Escape key dismissal, roving tabIndex keyboard navigation (`Tabs`, `RadioGroup`), ARIA attributes (`aria-expanded`, `aria-controls`, `aria-describedby`, `aria-invalid`, `aria-modal`), and semantic heading hierarchies.
  - **Never Color Alone:** Formulated `StatusIndicator`, `Badge`, and `Alert` to always combine semantic color with explicit SVG iconography or localized textual labels.
  - **Bilingual & Numeral Usability:** Implemented `toBengaliNumeral` formatting utility for roll numbers, page indicators, and timestamps. Component showcase (`frontend/src/components/ui/component-showcase.tsx`) demonstrates live switching between Bangla (`bn`) and English (`en`) with real educational institutional workflows.
  - **Quality Gates:** 64 Vitest tests passed with 100% success rate, 16 automated axe-core test suites passed, 100% strict TypeScript compliance (`tsc --noEmit`), and clean Next.js 15 production static builds.
- **Consequences:** Establishes a comprehensive, accessible, lightweight, and cohesive component library providing all UI building blocks required for subsequent application shells, dashboards, and institutional workflows.

### D33 & OCE-106: Responsive Application Shell, Navigation Primitives, and Multi-Role Navigation Architecture

- **Context:** Milestone 6.2.3 and OCE-106 mandate building a responsive, accessible application shell and reusable navigation primitives supporting desktop, tablet, and mobile devices across all six Release One roles (`HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`) for both Schools and Solo Coaching Centers. The shell must consume the established design tokens (`D31`) and core component library (`D32`), guarantee zero horizontal overflow at target breakpoints, satisfy $\ge 44\text{px}$ touch targets, implement skip-to-content keyboard accessibility, and ensure Bangla-first bilingual localization without role-specific layout code duplication.
- **Decision:**
  - **Modular Layout Architecture:** Built `AppShell` (`frontend/src/components/layout/app-shell.tsx`) orchestrating modular layout sub-components: `AppHeader` (global header with branding, role badge, language toggle, notifications, user dropdown), `AppSidebar` (collapsible 256px to 80px sidebar for desktop/tablet with tooltips), `MobileNav` (accessible slide-over drawer with backdrop blur, focus trap, and Escape key dismissal), `MobileBottomBar` (fixed mobile quick-action bar with 4 role-filtered quick links + drawer trigger), and `PageHeader` (integrated breadcrumbs, role badge, actions, and page title).
  - **Centralized Role-Scoped Navigation Registry:** Created `frontend/src/config/navigation.ts` defining `NAVIGATION_ITEMS` and helper selectors `getNavItemsForRole()` and `getQuickNavItems()`. Filters routes by role and institution type (`SCHOOL` vs `COACHING_CENTER`), correctly scoping school classes and coaching batches, attendance, exams, leave approvals, reports, and administrative settings.
  - **Multi-Device Adaptability & Zero Overflow:**
    - Desktop ($\ge 1024$px / `lg`): Persistent 256px sidebar collapsible to 80px icon rail.
    - Tablet (768px - 1023px / `md`): Collapsible sidebar or off-canvas drawer with full viewport elasticity.
    - Mobile ($< 768px$): Hidden sidebar, mobile header with hamburger menu, bottom navigation bar with 44px+ touch targets, and slide-over off-canvas drawer. Main content area features `pb-24` padding to prevent bottom bar overlap.
  - **Accessibility Standards (WCAG 2.2 AA):**
    - Skip-to-content landmark link (`#main-content`) with high-contrast keyboard focus styling.
    - Focus trapping and Escape key dismiss in `MobileNav` with `aria-modal="true"` and `role="dialog"`.
    - Semantic ARIA attributes across all controls: `aria-current="page"`, `aria-expanded`, `aria-controls`, and localized `aria-label`.
    - Zero axe-core accessibility violations across layout components and interactive showcase (`ShellShowcase`).
  - **Bangla-First Localization:** Extended `frontend/src/lib/i18n/dictionaries.ts` with complete navigation dictionaries for all section headers, routes, mobile controls, and user menus in both Bengali (`bn`) and English (`en`).
  - **Interactive Verification Harness:** Built `ShellShowcase` (`frontend/src/components/layout/shell-showcase.tsx`) allowing live role switching across all 6 roles, institution toggling (`SCHOOL` vs `COACHING_CENTER`), and viewport simulation (Desktop, Tablet, Mobile).
  - **Quality Gates:** 79 Vitest tests passing (100%), 18 automated axe-core test suites passing, 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing, Prettier formatted, and successful Next.js 15 production static builds.
- **Consequences:** Delivers a unified, role-aware, highly accessible shell and navigation system ready to host all future Milestone 6 dashboards and workflow screens without code duplication or role-specific layout fragmentation.

### D34 & OCE-107: Data-Dense Interaction Patterns, Table Scaffolding, and UI State Components

- **Context:** Milestone 6.2.4 and OCE-107 mandate building reusable searchable/filterable/sortable table patterns, filter chips, date controls, skeletons, empty states, inline errors, retry panels, confirmation dialogs, and success feedback. The patterns must build upon the design tokens (`D31`), core component library (`D32`), and application shell (`D33`), support Bangladeshi non-technical institutional users across Desktop and Mobile, enforce WCAG 2.2 AA accessibility, and work against isolated fixtures without premature M7 backend integration.
- **Decision:**
  - **Generic Accessible Data Table (`DataTable<T>`):** Built `DataTable` (`frontend/src/components/patterns/data-table/data-table.tsx`) supporting:
    - Sortable column definitions with semantic `aria-sort`, visual sort indicators, and keyboard activation (`Enter` / `Space`).
    - Dual density modes: relaxed `normal` (`py-3 px-4`) and high-density `compact` (`py-1.5 px-3`) for dense academic marksheets and student registries.
    - Checkbox selection with indeterminate master checkbox, active selected count, and bulk actions bar.
    - Integrated pagination (`DataTablePagination`) with localized record ranges and page links using Bengali numerals (`toBengaliNumeral`).
  - **Active Filter Chips & Filter Bar (`FilterBar`, `FilterChip`):** Displays currently active filters as visual chips with one-click dismiss and single-click "Clear all" filter reset.
  - **Date & Date-Range Controls (`DatePicker`, `DateRangePicker`):** Form-accessible HTML5 date pickers with standard focus rings, clear buttons, min/max range validation (`endDate >= startDate`), and non-technical quick presets ("আজ", "গতকাল", "গত ৭ দিন", "গত ৩০ দিন").
  - **Comprehensive UI State Components:**
    - `TableSkeleton`: Animated tabular placeholder loading state with `aria-busy="true"`.
    - `EmptyState`: Contextual zero-data graphic with localized message and reset action.
    - `RetryPanel`: High-visibility error card with `role="alert"`, error code badges, and prominent retry button with loading spinner.
    - `ConfirmationDialog`: Accessible modal alert dialog (`role="dialog"`, `aria-modal="true"`) for destructive operations with focus trap and Escape dismiss.
    - `SuccessFeedback`: Reusable status card confirming completed operations with checkmark icon and next action buttons.
    - `InlineError`: Compact inline alert banner for transient errors.
  - **Bangla-First Bilingual Support:** Full dictionary coverage for all table actions, density labels, date controls, and UI state texts in `frontend/src/lib/i18n/dictionaries.ts`.
  - **Realistic Sample Fixture & Interactive Showcase:** Created `frontend/src/fixtures/sample-students.ts` and interactive showcase `DataDenseShowcase` (`frontend/src/components/patterns/data-dense-showcase.tsx`) demonstrating live searching, sorting, filtering, row selection, bulk actions, and state switching between normal, loading, empty, error, and success views.
  - **Quality Gates:** 101 Vitest tests passing (100%), 22 automated axe-core test suites passing (0 violations), 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing, Prettier formatted, and successful Next.js 15 production static builds.
- **Consequences:** Completes the visual foundation and shared design system for Milestone 6.2 (OCE-98), enabling the immediate implementation of authentication, role navigation, and feature screens without inventing ad-hoc table or feedback patterns.

### D35 & OCE-99: Authentication, OTP Verification, and Registration Approval UI Architecture

- **Context:** Milestone 6.3 and OCE-99 mandate building the production authentication, 6-digit OTP verification, registration request, and registration pending approval screens for Amar School. The screens must build on the canonical frontend, design tokens (`D31`), component library (`D32`), application shell (`D33`), and interaction patterns (`D34`). They must implement Bangladeshi phone number validation (`013`–`019`), 6-digit numeric PIN, show/hide eye toggle, remember-phone functionality, 6-digit OTP entry with auto-advance and paste, 60-second countdown with Bengali numerals, registration flow with dual-language names and role selection, and an approval pending state adhering to DEC-07.
- **Decision:**
  - **Component Architecture (`frontend/src/components/auth/`):**
    - `LoginForm`: 11-digit Bangladeshi mobile validation (`013`–`019`), 6-digit PIN input with password masking/reveal toggle, and "Remember mobile number" checkbox.
    - **Strict Security Invariant:** Plaintext PIN is **NEVER** saved to browser storage (`localStorage` / `sessionStorage`). Only the phone number is optionally persisted (`localStorage.setItem('amar_school_remembered_phone', phone)`) if requested.
    - `OTPVerification`: 6 discrete input slots with auto-advance focus on digit input, backspace navigation, full clipboard paste handling, 60-second cooldown timer with localized Bengali numerals (`toBengaliNumeral`), resend action, and change phone number callback.
    - `RegistrationForm`: Account application form capturing Bangla and English full names, phone number, target institution, target role (`TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`, `HEAD_TEACHER`, `COACHING_DIRECTOR`), and 6-digit PIN and confirmation.
    - `RegistrationPending`: Approved workflow screen implementing DEC-07 (self-registration is gated by institution Head Teacher or Coaching Director approval). Displays application reference ID (`REG-YYYY-XXXXX`) with one-click clipboard copy, masked phone (`017****0001`), timestamp, explanation of approval requirement, and return-to-login button.
    - `AuthLayout`: Immersive branding layout with emerald gradient backdrop, trust indicators, security badges, and bilingual language switcher pill (`বাংলা` / `English`).
  - **Next.js 15 App Router Routes (`frontend/src/app/(auth)/`):**
    - Dedicated route group `(auth)` with shared layout.
    - Static page routes: `/login`, `/verify-otp`, `/register`, and `/registration-pending`.
    - Uses `<React.Suspense>` wrappers around client hooks (`useSearchParams`) to ensure flawless Next.js static page generation.
  - **Interactive Showcase Harness (`AuthShowcase`):** Embedded on home page for live demonstration and automated verification of all 4 authentication stages.
  - **Bangla-First Bilingual Dictionary:** Extended `frontend/src/lib/i18n/dictionaries.ts` with comprehensive `auth` dictionary in Bengali and English covering all titles, labels, error states, and notices.
  - **Accessibility & Quality Gates:** 125 Vitest tests passing (100%), 27 automated axe-core test suites passing (0 violations), $\ge 44\text{px}$ touch targets, 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing, Prettier formatted, and successful Next.js 15 production static builds.
- **Consequences:** Completes Milestone 6.3 (OCE-99) authentication foundation, establishing robust, secure, and accessible onboarding for all six roles before feature dashboard implementations.

### D36 & OCE-100: Role-Based Navigation, D04 Scoping Matrix, and Route Shell Architecture

- **Context:** Milestone 6.4 and OCE-100 mandate establishing the complete frontend navigation structure and route shells across the six approved Release One roles (`HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`) and both institution models (`SCHOOL` and `COACHING_CENTER`). The navigation must faithfully reflect the approved D04 visibility scoping matrix without treating client-side checks as security controls. It must deliver active navigation states, accessible breadcrumbs, consistent page titles, mobile navigation, and informative unauthorized (403 Forbidden) and not-found (404) presentation states.
- **Decision:**
  - **Client Session Context (`frontend/src/lib/session/`):** Built `SessionContext` (`session-context.tsx`) managing current user, active role, institution type, and tenant name. Provides canonical `SAMPLE_USERS` for all 6 roles, post-login redirect resolver (`getPostLoginRedirect()` mapping all roles to `/dashboard`), and helper `isRouteAccessible(pathname, role, institutionType)`.
  - **Standardized Route Shell Scaffolding (`RouteShell`):** Built `RouteShell` (`frontend/src/components/layout/route-shell.tsx`) pairing `PageHeader` (breadcrumbs, role badge, quick actions) with an accessible module capabilities overview card documenting role capabilities in alignment with D04. Supports flexible heading levels (`h1`, `h2`, `h3`) for strict WCAG 2.2 AA heading order compliance.
  - **Client-Side Permission Protection (`RoleRouteGuard` & `UnauthorizedState`):** Built `RoleRouteGuard` wrapping all dashboard routes. When a role attempts to navigate to a route outside its D04 matrix (e.g. Student navigating to `/settings` or School Teacher navigating to `/batches`), renders `UnauthorizedState` (`frontend/src/components/feedback/unauthorized-state.tsx`) presenting a 403 status explanation in Bangla/English, active role/institution badges, quick recovery links to permitted sections, and a return-to-dashboard button.
  - **Next.js 15 App Router Route Group (`(dashboard)`):** Created route group `frontend/src/app/(dashboard)/` hosting 13 primary module routes (`/dashboard`, `/academic`, `/batches`, `/classes`, `/students`, `/teachers`, `/attendance`, `/exams`, `/leaves`, `/notes`, `/documents`, `/reports`, `/settings`) and standalone `/unauthorized`.
  - **Interactive Verification Simulator (`RoleNavigationShowcase`):** Built interactive simulator embedded on the home page allowing live testing of role switching across all 6 roles, institution toggling between School and Coaching Center, navigation matrix breakdown (permitted vs hidden routes), and live route shell/unauthorized state preview.
  - **Quality Gates:** 145 Vitest tests passing (100%), 30 automated axe-core accessibility test suites passing (0 violations), 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing, Prettier formatted, and successful Next.js 15 production static builds (22 static pages generated).
- **Consequences:** Completes Milestone 6.4 (OCE-100), providing the canonical navigation backbone and route shells for all Release One roles and institution variations, ready to host role-specific dashboards (M6.5) and feature workflow screens (M6.6).

### D37 & OCE-101: Role-Specific Dashboards, Overview Experiences, and High-Fidelity Overview Architecture

- **Context:** Milestone 6.5 and OCE-101 mandate establishing production-grade dashboard and overview experiences for all six Release One roles (`HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, `TEACHER`, `AUTHORIZED_STAFF`, `STUDENT`) across both institution types (`SCHOOL` and `COACHING_CENTER`). Dashboards must answer the user's primary daily questions quickly with clear visual hierarchy, disciplined spacing, and zero fabricated metrics or deferred Release One features (no fees, online payment gateways, or guardian login accounts per DEC-04 and D19).
- **Decision:**
  - **Component Architecture (`frontend/src/components/dashboard/`):**
    - `MetricCard`: Accessible metric summary card featuring trend indicators, localized Bengali numerals (`toBengaliNumeral`), variant styling, and `aria-label`/`aria-busy` semantics.
    - `AttendanceChart`: Accessible CSS/SVG class and batch attendance progress breakdown, pairing responsive progress bars with an off-screen `sr-only` tabular data fallback for screen readers.
    - `PendingApprovals`: Actionable decision queue allowing interactive "Approve" and "Reject" state updates with visual badges and confirmation.
    - `ScheduleTable`: Class and teaching schedule table with time, subject, room, and status badges (`COMPLETED`, `IN_PROGRESS`, `UPCOMING`).
    - `QuickActions`: Primary workflow navigation grid with keyboard focus rings and active links.
    - `ActivityFeed`: Role-aware activity timeline with category-specific icon badges and relative timestamps.
    - Role-Specific Views (`views/`): Dedicated views for `HeadTeacherView`, `CoachingDirectorView`, `AssistantHeadTeacherView`, `TeacherView`, `AuthorizedStaffView`, and `StudentView` strictly reflecting D01–D04 permissions and PRD Addendum v1.1.
    - `DashboardView`: Container dynamically resolving role views via `useSession()`, supporting `normal`, `loading` (skeleton), `empty`, and `error` (retry panel) presentation states.
  - **Isolated Typed Fixtures (`frontend/src/fixtures/sample-dashboard.ts`):** Complete client-side fixtures cleanly typed in `frontend/src/types/dashboard.ts`, featuring realistic Bangladeshi names, subjects, and schedules. Separated so Milestone 7 can seamlessly replace fixtures with real Django REST API hooks.
  - **Interactive Review Simulator (`DashboardShowcase`):** Embedded on the home page (`frontend/src/app/page.tsx`), providing one-click role switching and UI state toggling (`Loaded`, `Skeleton`, `Empty`, `Error`) for live review and automated verification.
  - **Quality Gates:** 170 Vitest tests passing (100%), 38 automated axe-core accessibility test suites passing (0 violations), 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing with 0 warnings, Prettier formatted, and successful Next.js 15 production static builds (22 static pages generated).
- **Consequences:** Completes Milestone 6.5 (OCE-101), delivering the canonical dashboard foundation across all roles and setting the stage for Milestone 6.6 (OCE-102) feature screens and workflows.

### D38 & OCE-102: Release One Feature Screens and Workflows Architecture

- **Context:** Milestone 6.6 and OCE-102 mandate building the remaining approved frontend screens and user flows for Release One across all twelve core modules: institution setup, academic years, classes/batches, students, teachers, attendance, leave, exams/results, notes, documents, analytics/reports, and settings/entitlements. Every feature must function as an end-to-end operational task adhering to D01–D11, D02/D04, D29, PRD Addendum v1.1, and DEC-04 boundaries (deferred fees, notices, and guardian portal scope). Workflows must reuse shared primitives, provide practical search/filter/sort, accessible status indicators, review/confirmation dialogs for consequential actions, and maintain strict fixture isolation until Milestone 7 backend wiring.
- **Decision:**
  - **12 End-to-End Feature Workflows (`frontend/src/components/features/`):**
    - `StudentsWorkflow` (`/students`): Student directory with search, class filter, status filter, enroll modal with validation and optimistic add, and student details drawer with status toggle.
    - `TeachersWorkflow` (`/teachers`): Faculty directory with search by name/subject/phone, role filter, Add Teacher modal (scoped to Head Teacher and Assistant Head Teacher per D04), and Teacher profile drawer.
    - `ClassesWorkflow` (`/classes`): Formal school class and section cards, grade levels, student counts, room numbers, class teachers, and Add Class modal.
    - `BatchesWorkflow` (`/batches`): Coaching batch roster, schedule, capacity progress bars, seat occupancy percentages, and Add Batch modal (for Coaching Director).
    - `AcademicWorkflow` (`/academic`): Dual-tab interface supporting ADR D29 single active academic year policy (activating a year deactivates other years) and Holiday calendar with date range and category badges.
    - `AttendanceWorkflow` (`/attendance`): Daily class attendance roster, date picker, class selector, 4-way status toggle (`PRESENT`, `ABSENT`, `LATE`, `LEAVE`), summary metrics bar, "Mark All Present" bulk action, and "Submit Attendance" consequential action with confirmation dialog and automated guardian SMS alert queue confirmation.
    - `LeavesWorkflow` (`/leaves`): Leave application system with Pending Applications and History tabs, "Apply for Leave" modal, and role-scoped "Approve" / "Reject" decision actions with state transitions.
    - `ExamsWorkflow` (`/exams`): Exam scheduling and results publication with status badges (`SCHEDULED`, `MARKS_PENDING`, `PENDING_APPROVAL`, `PUBLISHED`), marks entry drawer with live letter grade calculation, draft submission, and Head Teacher publication approval gate enforcing `PERM-T009`.
    - `NotesWorkflow` (`/notes`): Subject handouts and study material repository with search and subject filter, simulated file download with counter update, and Upload Material modal.
    - `DocumentsWorkflow` (`/documents`): Restricted student document archive (birth certificates, TC, transcripts, NID) enforcing D04 clerical scope: Staff and Head Teacher upload/verify, Head Teacher alone permanently deletes with destructive confirmation modal.
    - `ReportsWorkflow` (`/reports`): Academic analytics and institutional reporting with monthly attendance trend bars, grade distribution breakdown, and PDF / Excel simulated export.
    - `SettingsWorkflow` (`/settings`): General institution profile form (editable by Head Teacher / Coaching Director), active academic year and SMS gateway quota indicators, and Release One Plan Matrix comparing Basic Plan vs Premium AI Plan (per D04 Section 9) with explicit DEC-04 boundary confirmation.
  - **Interactive Simulator & Landing Showcase (`FeaturesShowcase`):** Embedded on the home page (`frontend/src/app/page.tsx`), providing 12-module pill navigation and interactive role switching across all six roles for end-to-end review.
  - **Next.js 15 Integration:** All 12 routes in `frontend/src/app/(dashboard)/` mount their respective workflows inside `RouteShell` with breadcrumbs, role badges, and accessible headings.
  - **Quality & Accessibility Gates:** 191 Vitest unit and integration tests passing (100%), 41 automated axe-core accessibility test suites passing with 0 violations (WCAG 2.2 AA compliant), 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing with 0 warnings, Prettier 100% formatted, and Next.js 15 production build generating 22/22 static pages without errors.
- **Consequences:** Completes Milestone 6.6 (OCE-102), concluding all feature UI and interactive workflow requirements for Milestone 6 before Milestone 7 live API integration.

### D39 & OCE-103: Milestone 6 Quality, Localization, Accessibility Sign-Off, and Milestone 7 Handover Gate

- **Context:** Milestone 6.7 and OCE-103 mandate the final quality, localization, and accessibility verification of the complete canonical frontend built from scratch in `frontend/`. This includes validating Bangladesh-first typography and bilingual parity across all modules, achieving WCAG 2.2 Level AA accessibility compliance across all components and workflows, ensuring responsive layouts across mobile, tablet, and desktop viewports, and establishing crystal-clear fixture boundaries and integration contracts for Milestone 7 Django REST API wiring.
- **Decision:**
  - **Bangla-First Localization Foundations (`frontend/src/lib/i18n/`):**
    - Built comprehensive formatting utilities (`formatNumber`, `formatDate`, `formatPercentage`, `formatCurrency`, `formatOrdinal`) supporting canonical Bengali numerals (`০-৯`), Bengali month and weekday names, and Bangladeshi Taka (`৳`).
    - Verified 100% dictionary parity across Bengali (`bn`) and English (`en`) for all 12 feature workflow modules, authentication screens, navigation primitives, and role dashboards.
    - Verified typography rendering, complex conjuncts (যুক্তবর্ণ), mixed scripts (Bengali prose with English acronyms like "HSC", "SMS", "GPA"), and long-text ellipsis/overflow handling without layout breakage.
  - **WCAG 2.2 Level AA Accessibility Sign-Off:**
    - Expanded automated axe-core coverage to **51 comprehensive test suites** covering all 14 UI primitives, 5 feedback states, 4 navigation regions, 5 auth screens, 8 dashboard views, and all 12 feature workflows with **0 accessibility violations**.
    - Verified keyboard-first accessibility: visible 2px emerald focus rings, accessible Skip to Main Content link (`#main-content`), accessible names (`aria-label`) on all inputs and icon buttons, and modal/drawer focus trapping with `Escape` key listeners.
    - Verified touch targets: minimum 44x44px clickable target size on mobile bottom navigation and primary interactive controls.
  - **Role-Based User Journeys & D04 Invariant Testing (`frontend/src/tests/flows/role-journeys.test.tsx`):**
    - Added automated journey tests verifying end-to-end task completion and security boundaries across all six Release One roles: Head Teacher, Coaching Director, Assistant Head Teacher, Authorized Staff, Teacher, and Student.
    - Confirmed strict enforcement of Head Teacher exam publication gate (`PERM-T009`), single active academic year policy (ADR D29), and clerical document deletion restriction (ADR D04).
  - **Milestone 7 Handover & Integration Contracts:**
    - Authored `docs/FRONTEND_ARCHITECTURE_AND_M7_INTEGRATION.md` detailing the component hierarchy, App Router structure, and 16 target Django REST API endpoints with expected request/response contracts.
    - Documented `docs/LOCALIZATION_AND_ACCESSIBILITY_SIGN_OFF.md` with complete audit results and compliance evidence.
  - **Quality Gates:** 235 Vitest tests passing (100% across 17 test files), 51 axe-core test suites passing (0 violations), 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing with 0 warnings, Prettier 100% formatted, and Next.js 15 production build generating 22/22 static pages without errors.
- **Consequences:** Formally satisfies all acceptance criteria for OCE-103, certifying Milestone 6 (Frontend Development from Scratch) as fully complete and ready for Milestone 7 (Live API Integration and Production Wiring).

### D40 & OCE-78: Centralized Typed API Client, Structured Error Handling, and Backend Availability Registry

- **Context:** Milestone 7.1 and OCE-78 initiate Milestone 7 (Frontend–Backend Integration) by establishing the foundational HTTP client infrastructure, error normalization, and typed API contracts connecting the canonical Next.js App Router frontend to the versioned Django REST backend (`/api/v1`). Prior to integrating live backend endpoints module by module, the client layer requires robust timeout handling, request cancellation, multi-tenant and authentication header injection, transparent transient retries with exponential backoff, structured error parsing with Bangla-first user messages, standardized async query/mutation state machines, and an exhaustive audit of backend endpoint availability.
- **Decision:**
  - **Centralized Typed HTTP Client (`frontend/src/lib/api/client.ts`):**
    - Built canonical `ApiClient` class and singleton `apiClient` supporting `get`, `post`, `put`, `patch`, and `delete`.
    - Configurable base URL defaulting to `process.env.NEXT_PUBLIC_API_URL` or `/api/v1`.
    - Automated timeout management (default 15,000ms) utilizing internal `AbortController` linked with caller-provided `AbortSignal` for clean unmount teardown.
    - Dynamic injection of `X-Institution-ID` multi-tenant header and `Authorization: Bearer <token>` without storing secrets in browser `localStorage` or `sessionStorage`.
    - Dynamic `Accept-Language` header respecting active language (`bn-BD` vs `en-US`).
    - Transparent retry policy for transient, idempotent failures (status 0 network errors, 429 Too Many Requests honoring `Retry-After`, and 502/503/504 gateway failures) with exponential backoff and jitter. Strict non-retry of deterministic client errors (400, 401, 403, 404, 409).
    - Seamless handling of HTTP 204 No Content without JSON parse errors.
  - **Structured Error Normalization & Bilingual Messaging (`frontend/src/lib/api/errors.ts`):**
    - Built `ApiError` class capturing `status`, `code`, `details` (DRF field-level validation mapping), `traceId` (`X-Request-ID`), `retryAfterSeconds`, and `userMessage`.
    - Implemented first-class Bengali user messaging (`getUserMessage('bn')`) across all HTTP error categories: 400 validation, 401 unauthenticated / token expired, 403 permission denied / pending approval / inactive account, 404 not found, 409 conflict, 429 rate limit / lockout, 500+ server error, network drops, and timeouts (formatted with Bengali numerals).
    - Provided comprehensive type guards (`isApiError`, `isAuthError`, `isValidationError`, `isRateLimitError`, `isConflictError`, `isNotFoundError`, `isNetworkError`, `isServerError`).
  - **Backend Availability Registry & Blocker Identification (`frontend/src/lib/api/endpoints.ts`):**
    - Cataloged every frontend operation and mapped it to versioned Django endpoints.
    - Verified 29 existing production endpoints across M3 (Auth, Users, Tenancy, Guardians), M4 (Storage, Notifications, SMS, Audit), and M5.1 (Academic Years, Classes/Batches, Holidays, Enrollments).
    - Explicitly identified 12 missing/incomplete M5 module backend endpoints as blockers: Students CRUD (`OCE-38`), Teachers (`OCE-39`), Attendance (`OCE-40`), Exams (`OCE-41`), Results (`OCE-42`), Leaves (`OCE-46`), Notes (`OCE-47`), Documents (`OCE-48`), Reports (`OCE-49`), Subscriptions (`OCE-50`), Feedback (`OCE-53`), and Timetables (`OCE-57`). Documented that frontend screens for these modules remain fixture-driven until the respective M5 backend issues are implemented.
  - **Standardized UI Async State Abstraction (`frontend/src/lib/api/query.ts`):**
    - Built `useApiQuery` and `useApiMutation` hooks supporting declarative loading, empty (`determineIsEmpty`), error, and retry workflows.
    - Fully compliant with Next.js 15 / React 19 ESLint compiler constraints (zero refs accessed during render, no synchronous state mutations in effect bodies).
  - **Quality Gates:** 269 Vitest unit, contract, and flow tests passing (100% across 21 test files), 51 axe-core accessibility test suites passing (0 violations), 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing with 0 warnings, Prettier 100% formatted, and Next.js 15 production build generating 22/22 static pages without errors.
- **Consequences:** Completes Milestone 7.1 (OCE-78), establishing the typed client infrastructure and contract layer required for Milestone 7.2 (OCE-79) authentication and session lifecycle integration.

### D41 & OCE-79: Authentication, Session Lifecycle, Multi-Tenant Context, and In-Memory Token Architecture

- **Context:** Milestone 7.2 and OCE-79 integrate authentication, session restoration, token refresh rotation, and multi-tenant institution context with the versioned Django REST backend (`/api/v1/auth/*`). The system must enforce PRD AUTH-001 through AUTH-006, SEC-001 through SEC-006, and D08 security invariants: zero tokens or credentials in browser `localStorage` or `sessionStorage`, automatic silent access token renewal via refresh cookies/tokens, immediate revocation of compromised session families on replay detection, tenant isolation with backend-authoritative permissions, and seamless support for all six Release One roles across both school and coaching center tenants.
- **Decision:**
  - **In-Memory Token Store (`frontend/src/lib/api/token-store.ts`):**
    - Established an isolated, observable in-memory token store (`tokenStore`) holding `access_token` and optional in-memory `refresh_token`.
    - Strict security invariant: under no circumstances are tokens, credentials, or secrets written to browser `localStorage` or `sessionStorage`. Phone numbers remembered across sessions in the login form persist only the phone number string.
  - **Integrated Authentication Service (`frontend/src/lib/api/auth-service.ts`):**
    - Built canonical API service connecting `/api/v1/auth/login/`, `/api/v1/auth/refresh/`, `/api/v1/auth/logout/`, `/api/v1/auth/me/`, `/api/v1/auth/me/permissions/`, `/api/v1/auth/otp/request/`, `/api/v1/auth/otp/verify/`, and `/api/v1/auth/register/`.
    - Integrated deduplicated silent token refresh handler (`silentRefreshToken`) ensuring concurrent 401 API failures trigger at most one single refresh network call.
  - **Transparent 401 Silent Refresh in Centralized Client (`frontend/src/lib/api/client.ts`):**
    - Configured `ApiClient` interceptor: when an authenticated request receives HTTP 401 (e.g. token expired), it invokes `onTokenRefresh`, obtains a rotated access token, and transparently retries the failed request once.
    - If refresh fails (token revoked, replayed, or expired), triggers `onSessionExpired`, transitions session to `EXPIRED`, and routes to `/login?expired=true`.
  - **Session Context & Multi-Tenant State Machine (`frontend/src/lib/session/session-context.tsx`):**
    - Enhanced `SessionProvider` supporting full session state machine (`INITIALIZING`, `AUTHENTICATED`, `UNAUTHENTICATED`, `EXPIRED`, `PENDING_APPROVAL`).
    - Auto-restores session on startup via `/api/v1/auth/me/` with automatic silent refresh fallback.
    - Authoritative multi-tenancy: dynamically binds `X-Institution-ID` tenant header from active verified membership. Cross-tenant switching without membership is rejected without escalating privileges.
    - Preserves 100% backward compatibility for test fixtures, offline demonstrations, and role simulations.
  - **Quality Gates:** 293 Vitest unit, contract, and lifecycle tests passing (100% across 23 test files), 51 axe-core accessibility test suites passing (0 violations), 100% strict TypeScript compliance (`tsc --noEmit`), ESLint passing with 0 warnings, Prettier 100% formatted, and Next.js 15 production build generating 22/22 static pages without errors.
- **Consequences:** Completes Milestone 7.2 (OCE-79), securely wiring live authentication, session lifecycle, and tenant context into the canonical frontend while strictly keeping the 12 backend-blocked feature modules fixture-driven.

### D42 & OCE-80: Academic, Student and Teacher Workflow Integration

- **Context:** Milestone 7.3 and OCE-80 connect the frontend academic, student enrollment, and teacher workflows to live versioned Django REST APIs (`/api/v1/*`). Prior work in Milestone 5 established backend endpoints for academic years, school classes and coaching batches, holidays, and student enrollments (OCE-37), as well as institution memberships (OCE-64). The frontend must wire these verified endpoints into `AcademicWorkflow`, `ClassesWorkflow`, `BatchesWorkflow`, `StudentsWorkflow`, and `TeachersWorkflow` while enforcing critical project invariants: strict preservation of DEC-05 (no sections in the Release One UI), adherence to fixture-backed boundaries for unbuilt backend domains (student demographic CRUD from OCE-38 and teacher subject specialization from OCE-39), multi-tenant isolation via `X-Institution-ID`, bilingual localization (`bn`/`en`), and WCAG 2.2 AA accessibility.
- **Decision:**
  - **Typed Academic API Service (`frontend/src/lib/api/academic-service.ts`):**
    - Implemented `academicService` using `apiClient` with full TypeScript typing for models and payloads:
      - Academic Years: `GET /api/v1/academic-years/`, `POST /api/v1/academic-years/`, `POST /api/v1/academic-years/<id>/activate/`, `POST /api/v1/academic-years/<id>/archive/`.
      - Classes & Batches: `GET /api/v1/classes/?class_type=...`, `POST /api/v1/classes/`, `POST /api/v1/classes/<id>/archive/`.
      - Holidays: `GET /api/v1/holidays/`, `POST /api/v1/holidays/`, `DELETE /api/v1/holidays/<id>/`.
      - Student Enrollments: `GET /api/v1/enrollments/`, `POST /api/v1/enrollments/`, `POST /api/v1/enrollments/<id>/promote/`, `POST /api/v1/enrollments/bulk-promote/`, `POST /api/v1/enrollments/<id>/withdraw/`.
      - Faculty Roster & Memberships: `GET /api/v1/institutions/<institution_id>/memberships/?role=TEACHER`.
  - **Strict Adherence to DEC-05 (No Sections in UI):**
    - Completely purged section management, section input fields, and section badge chips from `ClassesWorkflow` (`frontend/src/components/features/classes-workflow.tsx`).
    - Replaced section UI with class capacity, grade level, and academic year metadata.
    - Preserved section relationships strictly within the backend data model for future compatibility, guaranteeing Release One users see clean class/grade management without section complexity.
  - **Live Workflow Integration with Fixture Boundaries:**
    - `AcademicWorkflow`: Integrated live academic years, single-active-year activation (D29), year archival, and holiday management with optimistic updates and background API sync.
    - `ClassesWorkflow` & `BatchesWorkflow`: Filter by `class_type` (`CLASS_GRADE` vs `COACHING_BATCH`), supporting live creation, archival, and capacity monitoring with graceful fixture fallback.
    - `StudentsWorkflow`: Wired live enrollment queries, student promotion, bulk promotion, and withdrawal workflows. Student demographic CRUD remains fixture-driven per OCE-38 backend blockage.
    - `TeachersWorkflow`: Wired live faculty roster queries to institution teacher memberships. Teacher subject specialization and assignment remains fixture-driven per OCE-39 backend blockage.
  - **Quality Gates:** 317 Vitest tests passing across 24 test suites (100% pass rate), 51 axe-core accessibility suites passing (0 violations), strict TypeScript type-checking (`tsc --noEmit`), ESLint passing with 0 errors/warnings, Prettier 100% formatted, Next.js 15 production build generating 22/22 static pages without errors, backend Django checks passing (0 issues), 0 migration drift, and backend academic test suite passing (43/43).
- **Consequences:** Completes Milestone 7.3 (OCE-80), integrating academic, student enrollment, and faculty workflows with verified backend services while safeguarding DEC-05 and respecting unbuilt module boundaries.

### D43 & OCE-83: Analytics, Subscription, AI and Notification Integration Architecture

- **Context:** Milestone 7.6 and OCE-83 integrate the in-app notification feed, unread count badges, read markers, SMS delivery history and outbox dispatch, institution audit trail logging, and AI assistant preview tools with verified versioned Django REST APIs. The frontend must preserve PRD SEC-005 environment boundaries (preventing unauthorized or uncontracted AI exposure in production), enforce multi-tenant isolation via `X-Institution-ID`, restrict privileged features (SMS dispatch to administrative staff, audit logs to leadership with `AUDIT_VIEW`), and maintain fixture-driven boundaries for unbuilt backend domains (Reports summary from OCE-49 and Subscription plan matrix from OCE-50 per DEC-04).
- **Decision:**
  - **Typed Notification, SMS, Audit & AI Service (`frontend/src/lib/api/notification-service.ts`):**
    - Built canonical API service using `apiClient`:
      - In-App Notifications: `GET /api/v1/notifications/in-app/`, `GET /api/v1/notifications/in-app/unread-count/`, `POST /api/v1/notifications/in-app/<id>/read/`, `POST /api/v1/notifications/in-app/mark-all-read/`, `POST /api/v1/notifications/devices/`.
      - SMS Outbox & Tracking: `GET /api/v1/institutions/<id>/sms/`, `POST /api/v1/institutions/<id>/sms/send/`.
      - Tenant Audit Logs: `GET /api/v1/institutions/<id>/audit-logs/` (supporting `action_code` and date filters).
      - AI Preview Endpoints: `POST /api/v1/dev/ai/` (`action: "generate_questions"`, `action: "analyze_note"`).
  - **Accessible In-App Notification Center (`frontend/src/components/layout/notification-center.tsx`):**
    - Integrated live notification center into `AppHeader`, replacing the static bell icon with an interactive popover dialog adhering to WCAG 2.2 AA.
    - Real-time unread badge counter formatted in Bengali numerals (` formatNumber(unreadCount, locale)`).
    - Supports marking individual notifications as read or marking all read via backend API sync with optimistic UI updates.
  - **Live SMS Gateway & Audit Trail in Settings (`SettingsWorkflow`):**
    - Enhanced `SettingsWorkflow` with role-gated tabs:
      - `SMS` Tab: Accessible to `HEAD_TEACHER`, `COACHING_DIRECTOR`, and `AUTHORIZED_STAFF`. Provides live SMS usage status, dispatch logs table, and a quick SMS dispatch dialog with recipient phone and purpose validation.
      - `AUDIT` Tab: Scoped strictly to `HEAD_TEACHER` and `COACHING_DIRECTOR` (enforcing backend `AUDIT_VIEW` permission). Displays immutable compliance audit events with action code filters.
  - **Controlled AI Preview & Environment Guardrails (PRD SEC-005):**
    - Built interactive AI question generator (MCQ quiz creation with options, correct answer badge, and Bengali explanation) and study note analyzer (summary, key concept chips, and review questions).
    - Enforced environment guardrails: explicitly informs users when in development mode and prevents errors if production backend returns HTTP 404 (`DEBUG=False`), ensuring zero uncontracted production leaks.
  - **Fixture Boundaries Maintained (OCE-49 & OCE-50):**
    - Kept `ReportsWorkflow` driven by canonical fixtures (`SAMPLE_REPORTS_DATA`) with client-side export generation.
    - Kept the Basic Plan vs Premium AI Plan Matrix in `SettingsWorkflow` driven by fixtures per ADR D04 Section 9 and DEC-04 (payment gateways and fee collection deferred).
  - **Quality Gates:** 333 Vitest tests passing across 26 test suites (100% pass rate), 51 axe-core accessibility suites passing (0 violations), strict TypeScript type-checking (`tsc --noEmit`), ESLint passing with 0 warnings/errors, Prettier 100% formatted, Next.js 15 production build generating 22/22 static pages without errors, backend Django checks passing (0 issues), and backend Ruff passing.
- **Consequences:** Completes Milestone 7.6 (OCE-83), integrating live multi-channel notifications, SMS dispatch tracking, tenant audit trails, and development AI tooling while safeguarding SEC-005 and preserving fixture boundaries.

### D44 & OCE-82: Notes, Documents, and Private Storage Integration Architecture

- **Context:** PRD FR-026, FR-029, FR-031, NFR-003, D04 (Roles and Permissions Section 5 & 6.4), D06 (Section 8.1), D15, D23 (OCE-72), and Milestone 7.5 (OCE-82) mandate the integration of academic class notes and restricted student documents with the versioned Django private storage subsystem (`/api/v1/institutions/<institution_id>/files/`). The frontend must enforce D04 governance rules (School-only access for sensitive records; Head-Teacher-only deletion of restricted documents via PERM-T014; Authorized Staff restricted to upload/view via PERM-T012; Teacher/Student exclusion), support multipart uploads with binary magic-byte verification, request time-limited (15-min) HMAC-signed presigned download URLs, and prevent raw server filesystem paths from ever being exposed to clients. Furthermore, teacher feedback/observations (OCE-53) and timetable schedules (OCE-57) must remain strictly fixture-driven per ADR D40 availability matrix (`PENDING_BACKEND_M5`), preventing fabrication of unbuilt backend endpoints.
- **Decision:**
  - **Typed Private Document Service (`frontend/src/lib/api/document-service.ts`):**
    - Built canonical API client service `documentService` using `apiClient`:
      - Scoped File Listing: `GET /api/v1/institutions/:institutionId/files/?category=<class_note|restricted_document|general>`
      - Multipart Upload: `POST /api/v1/institutions/:institutionId/files/upload/` transmitting `FormData` with binary blob, `file_category`, and `description`.
      - Metadata Retrieval: `GET /api/v1/institutions/:institutionId/files/:id/`
      - Role-Restricted Soft Deletion: `DELETE /api/v1/institutions/:institutionId/files/:id/`
      - Secure Expiring Download URLs: `GET /api/v1/institutions/:institutionId/files/:id/download/` generating 15-minute time-limited presigned or HMAC-signed download links.
      - Direct Browser Download: `documentService.triggerBrowserDownload(institutionId, fileId)` obtaining authorized URLs and initiating browser download via temporary DOM anchor.
  - **Endpoint Registry & Type Hardening (`endpoints.ts` & `types.ts`):**
    - Registered `FILES_LIST`, `FILES_UPLOAD`, `FILES_DETAIL`, `FILES_DELETE`, and `FILES_DOWNLOAD` as `VERIFIED_AVAILABLE` under `M4_SHARED_SERVICES`.
    - Hardened `StoredFileRecord` to precisely mirror Django `StoredFileSerializer` fields (`id`, `original_filename`, `file_category`, `detected_mime_type`, `size_bytes`, `checksum_sha256`, `description`, `uploaded_by_id`, `uploaded_by_phone`, `created_at`, `updated_at`).
    - Added `FileUploadPayload` and `PresignedDownloadRecord`.
  - **Restricted Student Documents Governance (`DocumentsWorkflow`):**
    - **School-Only Guard (D04 Section 6.4):** Implemented client-side boundary check preventing Coaching Centers from accessing student document archives (`institutionType === 'COACHING_CENTER'` renders an informative D04 guidance banner).
    - **Role Permissions (D04 Section 6.4):**
      - `HEAD_TEACHER`: Full access to view, upload, verify, and delete (`STUDENT_DOCUMENT_DELETE`, PERM-T014).
      - `AUTHORIZED_STAFF`: Access to view, download, and upload (`STUDENT_DOCUMENT_UPLOAD`, PERM-T011, PERM-T012). Deletion action is explicitly suppressed and rendered as a locked badge with D04 notice ("শুধুমাত্র প্রধান শিক্ষক সংবেদনশীল নথি মুছতে পারেন").
      - `TEACHER` and `STUDENT`: Rendered with restricted access shield notice (PERM-T013).
    - **Upload Constraints:** Client-side max size validation of 5 MB (`MAX_SIZE_RESTRICTED_DOCUMENT`) matching backend validator `validate_file_upload`.
  - **Class Notes & Handouts Integration (`NotesWorkflow`):**
    - Scoped listing of `class_note` materials across both Schools and Coaching Centers.
    - Multipart upload with client-side 10 MB limit (`MAX_SIZE_CLASS_NOTE`).
    - Authorized deletion: Head Teacher, Coaching Director, or original uploader teacher (`uploadedById === user.id`).
    - Secure HMAC streaming download via presigned URLs.
  - **Fixture Shielding (OCE-53 & OCE-57):**
    - Teacher feedback/observations (`/api/v1/feedback/observations/`) and timetable schedule grids (`/api/v1/timetables/`) remain strictly fixture-driven per ADR D40 availability matrix. No unapproved routes or mock server mocks were fabricated.
  - **Quality Gates:** 353 Vitest tests passing across 28 test suites (100% pass rate), 51 axe-core accessibility suites passing (0 violations, WCAG 2.2 AA), strict TypeScript (`tsc --noEmit`), ESLint passing with 0 warnings/errors, Prettier 100% formatted, Next.js 15 production build generating 22/22 static pages without errors, backend Django checks passing (0 issues), backend Ruff passing, and 41 backend storage pytest unit tests passing.
- **Consequences:** Completes Milestone 7.5 (OCE-82), providing production-grade, secure private file storage integration for student records and study notes with airtight D04 role enforcement and zero leakage of internal storage paths.

### D45 & OCE-81: Attendance, Leave, Exams, and Results Fixture-Driven Workflow Boundaries and D04 Governance

- **Context:** PRD Section 7, D02, D04 (Roles and Permissions Sections 5.1, 5.2, 5.3, 6.1, 6.2, 6.3), D40 (Backend Availability Matrix), and Milestone 7.4 (OCE-81) govern Attendance recording, Leave application and approval, Exam scheduling, Marks entry, and Results publication. With backend modules for Attendance (`OCE-40`), Exams (`OCE-41`), Results (`OCE-42`), and Leaves (`OCE-46`) currently residing in the Milestone 5 backlog and unbuilt in Django, these workflows must remain fixture-driven per ADR D40 `PENDING_BACKEND_M5`. In adherence to D06 and project governance, zero fake backend routes or mock API persistence may be fabricated. The frontend must preserve state transitions, handle input validation non-destructively, and enforce D04 role governance:
- **Decision:**
  - **Attendance Workflow Governance (`AttendanceWorkflow`):**
    - Driven by canonical fixture `SAMPLE_ATTENDANCE_ROSTER`.
    - Role Gating: `TEACHER`, `HEAD_TEACHER`, `COACHING_DIRECTOR`, `ASSISTANT_HEAD_TEACHER`, and `AUTHORIZED_STAFF` can record and modify daily attendance. `STUDENT` role is strictly view-only with disabled status toggles and an informative read-only banner.
    - Approved Leave Distinction: Differentiates approved leave (`LEAVE`) from unexcused absence (`ABSENT`). Explicitly indicates that approved leave suppresses automated guardian absence SMS alerts (D04 / DEC-09).
    - Unsaved State Preservation: Tracks `isDirty` state when status or remarks are modified, rendering a visual unsaved changes badge before submission.
    - Bilingual Confirmation Dialog: Presents itemized counts (Present, Absent, Late, Leave) and confirms the exact number of guardian SMS alerts queued for absent students.
  - **Leaves Workflow & Anti-Self-Approval (`LeavesWorkflow`):**
    - Driven by canonical fixture `SAMPLE_LEAVE_APPLICATIONS`.
    - Decision Routing:
      - Student Leaves (D04 Section 6.1): Can be approved/rejected by Class Teacher, Assistant Head Teacher, Head Teacher, or Coaching Director.
      - Teacher Leaves (D04 Section 6.2): Sole decision-maker is `HEAD_TEACHER` or `COACHING_DIRECTOR`. Non-leadership roles see a D04 restriction notice.
    - Anti-Self-Approval (`PERM-T008`): Prevents users (including Head Teachers) from approving their own leave applications (`applicantId === user.id` or name match), rendering disabled decision buttons and a dedicated D04 warning badge.
    - Non-Destructive Form Validation: Validates required applicant name and reason without wiping user-entered inputs on error.
  - **Exams Workflow & Draft Marks Preservation (`ExamsWorkflow`):**
    - Driven by canonical fixtures `SAMPLE_EXAMS` and `SAMPLE_EXAM_STUDENT_MARKS`.
    - Exam Scheduling: Inline validation for title and total marks (10–100) preserving form inputs on validation failure.
    - Marks Entry: Student roster with numeric input clamped between 0 and total marks. Dynamic calculation of Bangladesh NCTB letter grades (`A+`, `A`, `A-`, `B`, `C`, `D`, `F`).
    - Draft Preservation: Supports both saving marks as draft (`handleSaveDraftMarks`, status `MARKS_PENDING`) and submitting for approval (`handleSaveMarks`, status `PENDING_APPROVAL`).
  - **Results Approval & Student Privacy Gate (`ExamsWorkflow`):**
    - Head Teacher Publication Gate (`PERM-T009`): When `exam.status === 'PENDING_APPROVAL'`, only `HEAD_TEACHER` or `COACHING_DIRECTOR` can approve and publish results. Teachers see a locked badge indicating approval is pending.
    - Explicit Publish Confirmation: Mandatory confirmation modal before official publication.
    - Student Privacy Gate (`PERM-T010` & `PERM-T001`): `STUDENT` role can only view `PUBLISHED` exams; unpublished exams (`SCHEDULED`, `PENDING_APPROVAL`, `MARKS_PENDING`) are completely hidden. When viewing results, students see an individual result sheet card displaying their own score, grade, and status, without exposing classmates' private marks.
  - **Quality Gates:** 366 Vitest tests passing across 29 test suites (100% pass rate), 51 axe-core accessibility suites passing (0 violations, WCAG 2.2 AA), strict TypeScript (`tsc --noEmit`), ESLint passing with 0 warnings/errors, Prettier 100% formatted, Next.js 15 production build generating 22/22 static pages without errors, backend Django checks passing (0 issues), and backend Ruff passing.
- **Consequences:** Completes Milestone 7.4 (OCE-81), providing complete, high-fidelity, accessible frontend workflows for attendance, leaves, exams, and results that enforce D04 security and role governance while safeguarding ADR D40 boundaries without fabricating unbuilt backend endpoints.

### D48 & OCE-38: Student Profiles, Demographic CRUD, Multi-Tenant Enrollment Isolation, and Frontend Integration

- **Context:** PRD FR-001, FR-002, FR-003, D01 (Tenancy Section 3), D02, D04 (Roles and Permissions Sections 5.1 & 6.5, PERM-T001), D05 (Business Rules Section 4), D06 (Database Design Section 4.5), DEC-05 (Academic Structure & Enrollment History Preservation), and Milestone 5.2 (OCE-38) govern the creation, management, demographic maintenance, and lifecycle archival of student profiles. Student identities require strict multi-tenant scoping, unique student identification and admission numbering per institution, non-destructive lifecycle transitions preserving historical academic enrollments and grade rosters, D04 role authorization (leadership write, teacher read-only, student self-only), structured audit event logging (`student.create`, `student.update`, `student.archive`), and canonical typed frontend integration with live REST endpoints (`/api/v1/students/*`).
- **Decision:**
  - **Tenant-Scoped Student Profile Domain (`backend/apps/students/`):**
    - Created dedicated Django application `apps.students` registered in `LOCAL_APPS`.
    - Implemented `StudentProfile` inheriting from `TenantScopedModel`:
      - Primary Key: UUID.
      - Tenant & Identity Keys: Foreign keys to `Institution`, `users.User`, and `users.InstitutionMembership`.
      - Identifiers: `student_id` (institution-scoped unique identifier) and optional `admission_number` (unique per institution for non-blank values via conditional constraint).
      - Demographics: Bilingual name fields (`name_bn`, `name_en`, and composite `display_name` property), `date_of_birth` (validated against future dates and ISO parsing), `gender` choices (`Gender`), `blood_group` choices (`BloodGroup`), `emergency_contact`, `address`, and extensible JSON `metadata`.
      - Lifecycle: Status (`StudentStatus`), `is_archived` boolean flag, `archived_at` timestamp, and `archived_reason`.
      - Relationships & History Preservation: Properties `.enrollments` (ordering by academic year), `.active_enrollment` (current active class/batch), and `.guardian_links` (institution-scoped guardian relationships).
  - **Domain Service & Atomicity (`StudentService`):**
    - `create_student`: Atomic transaction that validates tenant uniqueness for `student_id` and `admission_number`, resolves or creates user identity (synthesizing unique internal phone identity if student lacks a personal mobile), establishes an active `STUDENT` membership, links guardian contact and creates `StudentGuardian` M:N link, places initial class enrollment if specified, and records structured audit event `student.create`.
    - `update_student`: Atomic partial demographic mutation with uniqueness validation on code/admission changes, and audit event `student.update` recording `before_data` and `after_data`.
    - `archive_student`: Safe transition setting `is_archived=True` and `status=ARCHIVED` while strictly preserving historical academic records, grades, and attendance events in accordance with DEC-05 and PRD requirements, recording audit event `student.archive`.
  - **REST API Endpoints & D04 Authorization (`views.py`, `urls.py`, `permissions.py`):**
    - Endpoints:
      - `GET /api/v1/students/` & `GET /api/v1/institutions/:institution_id/students/`: List student profiles with search, class, academic year, status, and archive filtering with pagination.
      - `POST /api/v1/students/`: Create new student profile.
      - `GET /api/v1/students/:id/` & `GET /api/v1/institutions/:institution_id/students/:id/`: Detail lookup by UUID or student_id slug.
      - `PATCH /api/v1/students/:id/`: Demographic updates.
      - `POST /api/v1/students/:id/archive/`: Soft archival.
    - Role Governance (D04):
      - Leadership (`HEAD_TEACHER`, `COACHING_DIRECTOR`) and `AUTHORIZED_STAFF`: Full CRUD and archival permissions.
      - `TEACHER`: Read-only access within their institution; mutations blocked with 403 Forbidden.
      - `STUDENT`: Self-only access (`PERM-T001`); listing filters to own profile; retrieving or mutating another student's profile returns 403 Forbidden.
      - Non-members: Denied with 403 Forbidden.
    - Multi-Tenant Isolation: Cross-tenant access to another institution's students returns 404 Not Found to prevent identity enumeration.
  - **Frontend Integration (`frontend/src/`):**
    - Updated `endpoints.ts` to promote `STUDENTS_MANAGEMENT` to `VERIFIED_AVAILABLE` under `M5_ACADEMIC`, adding `STUDENT_DETAIL` and `STUDENT_ARCHIVE`.
    - Extended `types.ts` with `StudentProfileRecord`, `CreateStudentPayload`, `UpdateStudentPayload`, `ArchiveStudentPayload`, and brief sub-records.
    - Created typed `studentService` (`student-service.ts`) exporting `getStudents`, `getStudent`, `createStudent`, `updateStudent`, and `archiveStudent`.
    - Wired `StudentsWorkflow` (`students-workflow.tsx`) to `studentService` with automatic data mapping, optimistic UI resilience, and error fallback.
  - **Quality Gates:** 37 backend pytest tests passing across models, services, API, D04 permissions, and tenant isolation; zero Django migration drift; 0 Ruff check/format errors; 371 frontend Vitest tests passing across 30 test suites (100% pass rate); 51 axe-core accessibility suites passing (0 violations, WCAG 2.2 AA); strict TypeScript (`tsc --noEmit`); ESLint passing with 0 warnings/errors; Prettier 100% formatted; and Next.js 15 production build generating 22/22 static pages without errors.
- **Consequences:** Successfully recovers and delivers Milestone 5.2 (OCE-38), establishing the core student identity, demographic management, and enrollment subsystem of Amar School with airtight tenant isolation and DEC-05 compliance.

### D49 & OCE-39: Teacher Profile Domain, Identity Linkage, and Membership-Authoritative Lifecycle

- **Context:** OCE-39 and Milestone 5.3 require institution-specific teacher domain records that remain separate from authentication identity. D06 §4.5 specifies only `teacher_profiles(employee_code, designation)` linked to a membership and states "do not add unverified personal fields". The canonical frontend teacher directory (`frontend/src/components/features/teachers-workflow.tsx`, `TeacherRecord`) displays bilingual name, phone, role title, subjects, classes, status and join date, while `users.User` stores a single `name` and `phone_number`. DB-OQ-001 leaves the exact profile field set open. D48 established the approved pattern of storing bilingual names on the domain profile while identity, phone and membership lifecycle stay in M3.
- **Decision:**
  - **New tenant-scoped app `apps.teachers`** registered in `LOCAL_APPS`, containing `TeacherProfile(TenantScopedModel)` with:
    - UUID primary key and `institution` FK (tenant boundary).
    - `membership` FK to `users.InstitutionMembership` with `unique(institution, membership)` per D06 §4.5.
    - `name_bn` and `name_en` (both required; verified by the canonical frontend and consistent with `StudentProfile`).
    - `employee_code` (CharField 50, optional, unique per institution only when non-blank via conditional constraint).
    - `designation` (CharField 100, optional) — the D06 field rendered by the UI as role title.
    - `created_at` / `updated_at`.
  - **No duplication of M3 identity or lifecycle data:** phone stays on `user.phone_number`; join date stays on `membership.joined_at`; active/inactive stays on `membership.status`. The profile has no `is_active`, `is_archived` or `ON_LEAVE` field. Deactivation and reactivation are explicit membership status transitions, never deletion.
  - **Role constraint:** a profile may only reference a membership whose role is `TEACHER` or `HEAD_TEACHER`; `clean()` rejects cross-institution memberships and role mismatches.
  - **Identity provisioning:** creating a teacher resolves an existing `User` by normalised phone or creates one with no credentials, then creates or reuses an active role-specific membership. PIN, OTP and session lifecycle remain entirely in M3. A phone that already holds a teaching membership in the same institution returns `409 Conflict`.
  - **Non-teaching staff:** `COACHING_DIRECTOR` and `AUTHORIZED_STAFF` memberships do not receive a `TeacherProfile`. The teacher directory endpoint returns a union view of staff memberships with `profile_id = null` where no profile exists.
- **Consequences:** Teacher domain data is decoupled from authentication with one authority per concern. Employee code remains optional until OCE-52 defines CSV conventions. Leave-derived status is deferred to OCE-46. Frontend teacher contracts must drop the unbacked `ON_LEAVE` value.

### D50 & OCE-39: Teacher-Record Permission Matrix, Subject Permissions, and Deny-by-Default Scope

- **Context:** D04 §5 marks *Manage student/teacher records* as **OPEN** for Teacher, Head Teacher, Coaching Director and Authorized Staff, and §4 requires explicit action permissions rather than role-name checks. OCE-39's acceptance criterion states that authorized staff can manage teacher records. D48 established leadership and staff write access for student profiles with teacher read-only access. The central permission registry (`apps/users/permissions.py`) already enforces D04 grants server-side through `PermissionKey`, `ROLE_PERMISSIONS` and `HasInstitutionPermission`, with `AUTHZ-001` deny-by-default semantics.
- **Decision:**
  - Add explicit permission keys: `teacher.record.view`, `teacher.record.manage`, `subject.view`, `subject.manage`.
  - Grant them as follows:
    | Capability | Student | Teacher | Head Teacher | Coaching Director | Authorized Staff |
    | -- | -- | -- | -- | -- | -- |
    | `teacher.record.view` | NO | YES | YES | YES | YES |
    | `teacher.record.manage` | NO | NO | YES | YES | YES |
    | `subject.view` | NO | YES | YES | YES | YES |
    | `subject.manage` | NO | NO | YES | YES | YES |
  - Teacher-subject assignment operations require `teacher.record.manage` and `subject.view`.
  - Teachers receive read-only directory access so that attendance, leave, exams and future timetable workflows can resolve colleagues; they receive no mutation rights.
  - Teacher self-editing of name, phone or profile is **not** granted in OCE-39. Phone change is an identity operation governed by D08/SEC-008 and requires its own approved workflow.
  - All checks are enforced server-side through `HasInstitutionPermission` with `method_permissions`; client-side role checks are presentation only. Object-level access is restricted to the active tenant.
- **Consequences:** The OPEN D04 row is resolved narrowly for this module without granting a global capability. Negative tests must prove 403 for teacher mutations, student access and cross-tenant reads. Assistant Head Teacher inherits these grants only through its `HEAD_TEACHER` membership (D51).

### D51 & OCE-39: Assistant Head Teacher Representation via HEAD_TEACHER Membership and Designation

- **Context:** D04 §3.1 explicitly lists Assistant Head Teacher among roles excluded from Release One and instructs that it must not be created as an active role. `users.UserRole` contains only `STUDENT`, `TEACHER`, `HEAD_TEACHER`, `COACHING_DIRECTOR` and `AUTHORIZED_STAFF`. The canonical frontend nevertheless presents `ASSISTANT_HEAD_TEACHER` as a sixth role with its own dashboard, navigation and "Add Teacher" option, and merges fixture data with live memberships. Submitting that role to the live membership API would be rejected.
- **Decision:**
  - Do not add a new authentication or membership role. Represent an Assistant Head Teacher as a `HEAD_TEACHER` membership whose `TeacherProfile.designation` is "Assistant Head Teacher" (Bangla label supplied by the frontend).
  - The API exposes `role` (authoritative D04 role) and `designation` (display value) as separate fields. Filtering by Assistant Head Teacher is a designation filter, not a role filter.
  - The Add Teacher form stops offering `ASSISTANT_HEAD_TEACHER` as a membership role and offers it as a designation instead.
  - Existing Assistant Head Teacher dashboards and labelled screens remain presentational; every backend authorization decision uses the D04 role. Any future privilege differentiation requires a separate owner-approved decision.
- **Consequences:** No migration or permission-model change. The frontend role selector and teacher directory must distinguish role from designation. Assistant Head Teacher access equals Head Teacher access until a future decision states otherwise.

### D52 & OCE-39: Teacher, Subject, and Assignment Audit Event Catalogue

- **Context:** OCE-39 requires relevant audit events; M3.7 provides the append-only audit foundation (`apps/common/audit/services.py`, `record_audit_event`) and D48 established `student.create|update|archive`. OCE-56 owns the cross-module event catalogue and must register OCE-39's codes.
- **Decision:**
  - Emit the following action codes with `institution`, `actor_user`, `actor_membership`, `request_id`, IP and user agent:
    | Action code | Entity type | Payload |
    | -- | -- | -- |
    | `teacher.create` | `teacher_profile` | after: membership_id, role, name_bn, name_en, employee_code, designation |
    | `teacher.update` | `teacher_profile` | before/after: name_bn, name_en, employee_code, designation |
    | `teacher.deactivate` | `teacher_profile` | before/after: membership status |
    | `teacher.reactivate` | `teacher_profile` | before/after: membership status |
    | `teacher.subject.assign` | `teacher_subject_assignment` | after: teacher_membership_id, subject_id, assignment_id |
    | `teacher.subject.unassign` | `teacher_subject_assignment` | before: teacher_membership_id, subject_id, assignment_id |
    | `subject.create` | `subject` | after: name, code, is_active |
    | `subject.update` | `subject` | before/after: name, code, is_active |
    | `subject.deactivate` | `subject` | before/after: is_active |
  - Audit payloads never contain PINs, OTPs, tokens, password hashes or phone numbers. Identity is referenced by `user_id` / `membership_id` only. Free-text values are sanitised by the central audit service.
  - Events are emitted inside the domain transaction so an audit failure rolls back the mutation.
- **Consequences:** Tests must assert each code and that no phone or credential value appears in payloads. OCE-56 must include these codes in the consolidated catalogue.

### D53 & OCE-39: Tenant-Scoped Subject Ownership and Teacher-Subject Assignment Rules

- **Context:** D06 §4.4 defines `subjects` and `class_subjects` but deliberately leaves their uniqueness policy open, and defines no teacher-subject table. DB-OQ-004 leaves academic-year variance unresolved. D06 §5.2 references `teacher_membership_id` for timetable assignments, owned by OCE-57. The owner approved implementing `TeacherProfile`, institution-scoped `Subject`, and `TeacherSubjectAssignment` for specialisations only, deferring class/batch assignment.
- **Decision:**
  - **`Subject` lives in `apps.academic`** (academic structure domain), tenant-scoped, with `name` (120), `code` (40, optional), `is_active` and timestamps.
    - Unique per institution on case-insensitive `name`.
    - `code` unique per institution only when non-blank (conditional constraint).
    - Deactivation sets `is_active = False`; no destructive delete. Reactivation is permitted for an authorised manager.
    - No global or cross-institution subject catalogue in Release One.
  - **`TeacherSubjectAssignment` lives in `apps.teachers`**, tenant-scoped, keyed on `teacher_membership` (compatible with D06 §5.2) with `subject`, `is_active`, `deactivated_at` and timestamps.
    - `unique(institution, teacher_membership, subject)`.
    - Strict tenant consistency is validated on every assignment: the membership must belong to the same institution and hold an active `TEACHER` or `HEAD_TEACHER` role; the subject must belong to the same institution and be active. Cross-tenant or cross-role references are rejected with validation errors, never silently coerced.
    - Unassigning sets `is_active = False` and records an audit event; reassigning reactivates the same row.
    - Assignments grant no permissions and no scheduling authority.
  - **No academic-year dimension** in OCE-39. Assignments describe current specialisation only; historical, year-scoped data is deferred until a decision resolves DB-OQ-004.
  - **`class_subjects` and class/batch assignment are not implemented** in OCE-39 and remain with OCE-57.
- **Consequences:** One `academic` migration for `Subject` and one `teachers` migration for profile and assignment. Tests must cover case-insensitive name uniqueness, conditional code uniqueness, cross-tenant membership and subject rejection, inactive subject rejection, soft unassign, and reactivation.

### D54 & OCE-39: OCE-39 Teacher and Subject API Contract and Deferred Boundaries

- **Context:** D07 §4.3–4.5 lists teacher and subject endpoints but marks them **TO BE VERIFIED** and does not define paths, payloads, filters or error behaviour. `frontend/src/lib/api/endpoints.ts` currently registers `TEACHERS_MANAGEMENT` as `PENDING_BACKEND_M5` with `GET /teachers/`. D12 requires an agreed data and API contract before implementation.
- **Decision:** Adopt the following as the authoritative OCE-39 contract, implemented under `/api/v1` with UUID identifiers and institution-scoped mirrors identical to `apps/students/urls.py`:
  | Method | Path | Purpose |
  | -- | -- | -- |
  | GET / POST | `/api/v1/teachers/` | Union staff directory with filters / create teacher |
  | GET / PATCH | `/api/v1/teachers/{id}/` | Profile detail / update name, designation, employee code |
  | POST | `/api/v1/teachers/{id}/deactivate/` | Membership status transition to `INACTIVE` |
  | POST | `/api/v1/teachers/{id}/reactivate/` | Membership status transition to `ACTIVE` |
  | GET / POST | `/api/v1/teachers/{id}/subjects/` | List / assign a subject |
  | DELETE | `/api/v1/teachers/{id}/subjects/{subject_id}/` | Soft unassign |
  | GET / POST | `/api/v1/subjects/` | List / create subject |
  | GET / PATCH | `/api/v1/subjects/{id}/` | Detail / update subject |
  | POST | `/api/v1/subjects/{id}/deactivate/` | Soft deactivate subject |
  - List filters: `search` (Bangla/English name, phone, employee code), `role`, `designation`, `status`, `subject`, `is_active` where applicable; bounded `limit` / `offset` pagination returning `{count, results}` consistent with existing modules.
  - Error semantics: 400 validation, 401 unauthenticated, 403 role or tenant denial, 404 unknown or cross-tenant resource, 409 duplicate membership/employee code/subject name, 429 throttled.
  - `TEACHERS_MANAGEMENT` and new subject entries move to `VERIFIED_AVAILABLE` only after merge.
  - Explicitly **deferred**: `class_subjects` and `/class-subjects` (OCE-57), teacher CSV import and its columns (OCE-52), teacher feedback (OCE-53), leave-derived status (OCE-46), and any timetable model.
- **Consequences:** D07 remains a draft and is not rewritten by this decision; OCE-39's contract is the verified subset for this module. Frontend typed contracts and the endpoint registry must match it exactly.

### D55 & OCE-50: Coaching Center Student Limit Remains Unset and Is Distinct from Unlimited

- **Context:** DEC-09 and the PRD Addendum state the Coaching Center limit as "not stated"; OQ-013, D06 DB-OQ-014 and D11 R-015 all forbid inventing one. D06 §11.1 warns that a `NULL` `student_limit` may represent unlimited only after semantics are confirmed. The owner approved leaving the Coaching Center limit unset rather than choosing a number.
- **Decision:**
  - The Coaching Center plan is seeded with **no student limit configured**. No numeric limit is invented.
  - "Unset" is represented explicitly: `student_limit = NULL` with `unlimited_students = FALSE`. Premium alone uses `student_limit = NULL` with `unlimited_students = TRUE`. D06's schema gains this boolean so `NULL` is never overloaded.
  - While the limit is unset, the limit helper reports `limit_configured = false` and **does not block** student creation. The owner can configure a limit later without a code change.
  - Enforcement behaviour for a configured Coaching Center limit follows D56/D57 once a value exists.
- **Consequences:** `unlimited_students` is an additive refinement to D06 §11.1 and is flagged for confirmation in the OCE-50 specification. Tests must prove unset ≠ unlimited. OQ-013 stays open in the upstream documents and is not silently resolved. **Confirmed by D63; the representation is now approved.**

### D56 & OCE-50: Basic and Standard Student Limits Are Hard Caps

- **Context:** D05 §10.3, D02 WF-012, OQ-014 and D11 R-014 leave open whether the approximately 200 and 500 limits are caps or guidance, and require an owner-approved count definition. The owner approved treating both as hard caps.
- **Decision:**
  - School Basic enforces **200** students; School Standard enforces **500**; both are hard caps at student creation.
  - The count is performed server-side against the approved D62 definition; no client-supplied count or plan is trusted.
  - Premium remains unlimited; the Coaching Center plan remains unset per D55.
  - A cap applies to new student creation only; it never mutates existing records.
- **Consequences:** Boundary tests at `limit-1`, `limit` and `limit+1` are required. The counting definition is now approved as D62, unblocking enforcement. Upstream open question OQ-014 is superseded by this decision without rewriting D05.

### D57 & OCE-50: Student-Limit Enforcement, Downgrade and Lapse Behaviour

- **Context:** OQ-015, D05 §10.3, D02 WF-010/WF-012, D06 DB-OQ-015 and D11 R-016 require a decision on over-limit behaviour, plan transitions and lapse. D05 explicitly forbids deleting records or disabling historical reads as an invented response. The owner approved a non-destructive, block-on-create policy.
- **Decision:**
  - At or over a hard cap, student creation returns **409 `STUDENT_LIMIT_REACHED`**. No partial creation, deletion, archiving or silent reassignment occurs.
  - Archiving, withdrawal and graduation are never blocked and may reduce the count under D62.
  - A downgrade below current usage preserves every record; reads and updates continue; only new creation is blocked until usage falls below the cap.
  - Plan assignment is manual and remains `ACTIVE` until the owner supersedes it. There is **no automatic expiry, grace period or lapse automation** in Release One.
  - No read lockout, data deletion or feature shutdown follows a downgrade.
- **Consequences:** Assignment rows use only `ACTIVE`/`SUPERSEDED` and take effect immediately. Billing stays manual; no payment or renewal entities are introduced. OQ-015 is resolved for Release One without rewriting upstream documents.

### D58 & OCE-50: Platform-Owner Identity and Plan-Control Authorization Boundary

- **Context:** OQ-016, API-OQ-014, D07 §4.12 and D11 mark the owner identity and owner API as unresolved and blocked. D04 AUTHZ-010 already reserves `plan.manage` for superusers/staff and isolates it from institution roles. The owner approved reusing that boundary instead of building a separate login.
- **Decision:**
  - `plan.manage` remains the single owner capability and is granted only to Django **superusers or staff**.
  - Owner endpoints live under `/api/v1/platform/…`; they require `plan.manage`, are evaluated before tenant resolution, and ignore `X-Institution-ID`.
  - No institution role—including Head Teacher, Coaching Director or Authorized Staff—can create/edit plans, change entitlements, configure limits or assign plans.
  - No separate owner login, role or permission model is introduced in Release One.
  - The owner UI remains out of scope for OCE-50; D07's "blocked by owner auth decision" status is superseded for backend implementation only.
- **Consequences:** Platform events are audited with `institution_id = NULL`. A future owner UI can reuse the same capability. The owner identity model can still be revisited without schema changes to subscriptions.

### D59 & OCE-50: No Per-Plan Storage or File-Upload Limits in Release One

- **Context:** OQ-017, D05 §10.3, D06 DB-OQ-017 and D11 R-025 leave storage limits open and warn against inferring them. The owner approved keeping storage rules flat for Release One.
- **Decision:**
  - Plan entitlements do **not** include storage or file-upload limits. Existing platform-wide storage validation remains unchanged.
  - No quota fields, usage counters or upload-size variations are added by OCE-50.
- **Consequences:** OQ-017 is resolved as "no per-plan storage limits in Release One" without rewriting D05/D06. Revisiting it later requires a new decision and additive schema, not a breaking change.

### D60 & OCE-50: Backend Contract for Lower-Plan AI Access

- **Context:** OQ-018 and D05 §11 ask whether non-Premium AI features are hidden or shown with an upgrade message. The backend must remain authoritative regardless of UI (BR-PL-007, PERM-T015).
- **Decision:**
  - AI operations continue to require both the role permission (`ai.tools.use`) and the `ai_tools` entitlement.
  - When the entitlement is missing, the backend returns **403 `ENTITLEMENT_REQUIRED`** with `details.required_entitlement = "ai_tools"`.
  - Feature modules must call the shared entitlement helper; plan-name comparisons are forbidden.
  - Hiding versus showing an upgrade prompt is a frontend concern and is deferred.
- **Consequences:** M5.18 (OCE-54) can build against a stable error contract. The frontend can render either hidden or upsell states without backend changes. OQ-018 is resolved for the backend only.

### D61 & OCE-50: Institution Subscription Entitlement Read Access

- **Context:** The canonical frontend registers `GET /subscriptions/entitlements/` as `PENDING_BACKEND_M5` with dependency OCE-50 (`frontend/src/lib/api/endpoints.ts`). Feature gating is needed across roles, not only leadership, while edits must stay owner-only.
- **Decision:**
  - `GET /api/v1/subscriptions/entitlements/` is **read-only** and available to any authenticated user with an active membership in the resolved institution, regardless of role.
  - The response exposes plan code/name/price/limit state, the six entitlement flags, current student usage and assignment start.
  - Non-members, suspended institutions and unauthenticated callers are denied; no institution role can edit plans or entitlements.
  - No new institution permission key is introduced.
- **Consequences:** All roles can gate features consistently without leaking another tenant's data. The endpoint registry entry can move to `VERIFIED_AVAILABLE` after merge. Owner-only mutation remains governed by D58.

### D62 & OCE-50: Student Counting Definition for Plan Limits

- **Context:** D56 makes Basic (200) and Standard (500) hard caps, but D05 §10.3, D02 WF-012 and D06 leave the count definition open: "whether inactive/withdrawn students count" is explicitly unresolved. `StudentProfile` (`backend/apps/students/models.py`) has six statuses plus an independent `is_archived` flag, and `Enrollment` rows are historical academic records. The owner approved the proposed counting rule so enforcement can be enabled without guessing.
- **Decision:**
  - The count is the number of `StudentProfile` rows in the institution where `is_archived = False` **and** `status ∈ {ACTIVE, INACTIVE, SUSPENDED}`.
  - `GRADUATED`, `WITHDRAWN` and `ARCHIVED` (`is_archived=True`) do **not** count.
  - `Enrollment` records are never counted; they remain historical records only.
  - Archiving a student frees a seat without deleting history (DEC-05 preserved).
  - The count is computed server-side using this definition; clients cannot supply a count.
- **Consequences:** Limit enforcement is unblocked. Boundary tests must cover inactive, suspended, graduated, withdrawn and archived profiles. Archiving may reduce usage below a cap. Any future lifecycle status must be classified in this decision before it can affect limits. D05/D02 are resolved for Release One without being rewritten.

### D63 & OCE-50: Explicit Unlimited vs Unset Student-Limit Representation

- **Context:** D06 §11.1 warns that a `NULL` `student_limit` may represent unlimited only after semantics are confirmed, while D55 requires the Coaching Center limit to remain unset and Premium to be unlimited. A single nullable column cannot express both states safely.
- **Decision:**
  - `subscription_plans.unlimited_students` (Boolean, default `FALSE`) is added to the D06 schema.
  - Premium: `student_limit = NULL`, `unlimited_students = TRUE`.
  - Coaching Center: `student_limit = NULL`, `unlimited_students = FALSE` (not configured).
  - Capped plans: `student_limit` non-null, `unlimited_students = FALSE`.
  - Database check constraint: `student_limit IS NULL OR unlimited_students = FALSE`.
  - The read API exposes both fields; "unset" never blocks creation, "unlimited" never blocks creation, and only a configured cap enforces D56/D57.
- **Consequences:** The two limit states are unambiguous in storage, API and tests. D06's warning is satisfied without reinterpreting `NULL`. Future plans must declare one of the three states explicitly.

### D64 & OCE-50: Plan Assignment Status and Immediate Effective Date

- **Context:** D06 §11.3 leaves assignment status values and effective-date semantics open (DB-OQ-015), while D57 requires manual assignment without automatic expiry. D02 WF-010 also leaves assignment duration and history open.
- **Decision:**
  - `institution_plan_assignments.status` supports exactly `ACTIVE` and `SUPERSEDED`.
  - `effective_from` is set to the assignment timestamp; `effective_to` is set when superseded. Assignment takes effect immediately.
  - A partial unique index allows at most one `ACTIVE` assignment per institution; creating a new assignment supersedes the previous row in the same transaction.
  - No `EXPIRED`, `CANCELED`, grace-period or scheduled-future states are introduced in Release One.
  - History is append-preserved; prior assignments are never deleted.
- **Consequences:** Plan changes are immediate, auditable and race-safe. Future effective-dated or lapse policies require a new decision and additive schema. DB-OQ-015 is resolved for Release One without rewriting D06.

### D65 & OCE-50: In-Place Plan Editing Without Versioning

- **Context:** OCE-50 requires plan data to be editable without code changes, while D02 WF-009 leaves "impact of edits on existing institutions" and plan versioning open. Building a version table would add scope beyond the approved narrow owner-control area.
- **Decision:**
  - Plans are edited in place; `code` is immutable after creation, while `name`, `price_amount`, limit state and `is_active` remain editable.
  - Edits affect every institution currently assigned to the plan on the next request; there is no draft/publish workflow and no plan version history table.
  - Every edit writes an audit event with before/after values (D52 pattern, `subscription.plan.updated`).
  - A plan with `ACTIVE` assignments cannot be deactivated until those institutions are reassigned.
- **Consequences:** Owner changes are immediate and fully audited. Plan versioning, scheduled pricing and historical price reconstruction are explicitly deferred. D02 WF-009 is resolved for Release One without rewriting D02.

### D66 & OCE-50: Server-Side Enforcement of Mandatory Plan Entitlements

- **Context:** DEC-09 gives the owner control over per-plan SMS rules, but PLAN-003/004/008 (and BR-PL-004/005/006) define product minimums: result SMS, monthly attendance reports, push and email on every plan; immediate absence SMS and AI tools Premium-only; no daily per-student attendance SMS. R4 originally proposed warnings; the owner required server-side enforcement instead of advisory warnings.
- **Decision:**
  - **Mandatory entitlements** — `result_sms`, `monthly_attendance_report`, `push_notifications`, `email_notifications` — must be enabled on every plan. The owner API rejects any attempt to disable them with `409 MANDATORY_ENTITLEMENT`; seed and validation enforce this.
  - **Premium-only entitlements** — `immediate_absence_sms`, `ai_tools` — may only be enabled on the `PREMIUM` plan. Enabling them on any other plan is rejected with `409 PLAN_CONSTRAINT_VIOLATION`. Disabling them on Premium remains an owner choice.
  - There is no `daily_attendance_sms` entitlement; the API rejects unknown codes.
  - Constraints are enforced in the service layer and validated on both plan creation and entitlement updates; the client cannot bypass them.
- **Consequences:** Product rules cannot be violated through owner configuration. The owner retains legitimate control within approved constraints. Tests must cover disabling a mandatory entitlement, enabling a Premium-only entitlement on Basic/Standard/Coaching and unknown codes. This decision supersedes the warning-only approach in the earlier R4 draft.

### D67 & OCE-47: Class Note Domain, Academic Scope, and Author/Leadership Permissions

- **Context:** OCE-47 requires real class notes backed by M4 private storage. D06 Section 8.2 defines `notes` (class, subject, creator membership, title, description, content type, text or file, visibility), but leaves content states and edit/delete rights to frontend verification. D04 marks Head Teacher note creation OPEN; D44 (approved) explicitly permits Head Teacher and Coaching Director uploads. D05 BR-NT-001..007 requires class/subject organization, PDF/image/text support, student class scoping, and audit-preserving deletion.
- **Decision:**
  - **New tenant-scoped app `apps.notes`** with `Note` keyed to one `AcademicClass`, one `Subject` and the creator's `InstitutionMembership`; optional `StoredFile`.
  - **Content states:** `TEXT` (non-empty `text_content`, no file) or `PDF`/`IMAGE` (private file, no text body), enforced by a database CHECK constraint. No draft workflow in Release One.
  - **Visibility:** `PUBLISHED` or `ARCHIVED`. Archiving is a soft delete; the private file record is retained (BR-NT-007).
  - **Creation:** `HEAD_TEACHER`, `TEACHER`, `COACHING_DIRECTOR` hold `note.create`; `HEAD_TEACHER` gains `NOTE_CREATE` to resolve the D04 OPEN in favour of D44. Authorized Staff and Students cannot create notes.
  - **Viewing:** Students see only notes for classes with an ACTIVE enrollment. Teachers, Head Teachers and Coaching Directors see all institution notes. Class-teacher assignment scoping (OQ-PERM-003) is deferred with OCE-57's timetable/class-subject model.
  - **Editing:** only the creator may edit title/description/text content of a published note; leadership cannot edit another author's note.
  - **Deletion:** creator or leadership (`HEAD_TEACHER`, `COACHING_DIRECTOR`); archiving is audited and never deletes the file.
  - **Uploads:** routed through `FileStorageService` with category `class_note`, existing 10 MB limit, magic-byte validation, and no storage-key exposure.
  - **API:** `/api/v1/notes/`, `/notes/{id}/`, `/notes/{id}/download/` plus institution mirrors; list filters by search, class, subject and content type with `{count, results}` pagination.
  - **Audit:** `note.create`, `note.update`, `note.archive`; downloads reuse `file.download_url_generated`.
- **Consequences:** D04's OPEN Head Teacher note right is resolved consistently with D44. Student visibility is enforceable without a class-teacher assignment model; finer teacher scoping remains an explicit follow-up. OCE-48 will build document metadata on the same storage and authorization patterns.

### D68 & OCE-48: Restricted Student Document Metadata, School Scope and Access Matrix

- **Context:** OCE-48 adds business-level metadata for restricted student documents on top of M4 private storage. The issue text summarises the rule as "Head Teacher only", while the newer approved D44 (and D04 Section 6.4) define Head Teacher as the deletion gate and allow Authorized Staff to view and upload, with Teachers and Students excluded. The existing M4 endpoints, D44 frontend behaviour and storage tests already implement the D04/D44 matrix. OCE-48 also leaves verification status and hard-delete semantics undefined.
- **Decision:**
  - **New tenant-scoped app `apps.documents`** with `StudentDocument` metadata (`student_profile`, `StoredFile`, `document_type`, description, uploader membership, soft-delete fields) following D06 Section 8.3.
  - **School institutions only.** Coaching centers are denied even if a role has incidental membership; the UI shows the D04 guidance notice.
  - **Access matrix follows D04/D44:** `HEAD_TEACHER` (including Assistant Head Teacher via membership) views, uploads and deletes; `AUTHORIZED_STAFF` views and uploads but cannot delete; Teachers, Students and other roles are denied.
  - OCE-48's "Head Teacher only" shorthand is read as excluding non-clerical roles, not as removing the previously approved Authorized Staff view/upload rights. If literal Head-Teacher-only access is intended, the change is isolated to `VIEW_ROLES`/`UPLOAD_ROLES` in `apps.documents.services`.
  - **Deletion:** soft delete of metadata and the private file; retained for audit. No hard delete or public URL.
  - **No verification-status field:** D06 defines none and the frontend's previous client-only "verify" action was removed rather than persisted without an approved model.
  - **APIs:** `/api/v1/documents/`, `/documents/{id}/`, `/documents/{id}/download/` plus institution mirrors, search/filter/pagination.
  - **Uploads** reuse `FileStorageService` with category `restricted_document`, existing 5 MB limit, magic-byte validation and no storage-key exposure.
  - **Audit:** `student_document.create`, `student_document.update`, `student_document.delete`.
- **Consequences:** Document metadata now has a real domain layer without duplicating M4 storage. If the owner confirms literal Head-Teacher-only access, only the role tuples and tests change. Verification workflows require a new approved field/decision.

### D69 & OCE-40: Period-Wise Attendance Model, Correction History and Permission Boundary

- **Context:** OCE-40 requires period-wise attendance with corrections, holidays, approved leave and downstream events. D06 §5 defines `attendance_records` and `attendance_events`; D02/D05 require configurable periods, history preservation and approved-leave distinction. D04 leaves Head Teacher attendance recording as OPEN, and the teacher class/period scope depends on the timetable model owned by OCE-57, which is not implemented yet. The leave module (OCE-46) is also not implemented.
- **Decision:**
  - **New tenant-scoped `apps.attendance`** with `AttendancePeriod`, `AttendanceRecord` and append-only `AttendanceEvent` per D06 §5.1, §5.3 and §5.4. No section management.
  - **Statuses:** `PRESENT`, `ABSENT`, `APPROVED_LEAVE`. Approved leave is a distinct state so M5.19 can suppress Premium absence SMS; no messages are sent by this module.
  - **Unique** `(institution, enrollment, date, period)`; bulk submissions are atomic and idempotent. Corrections update the current row and append an `AttendanceEvent` with actor and reason.
  - **Holidays** reject attendance entry; dates must fall inside the class and enrollment academic years; only active enrollments can receive new attendance.
  - **Permissions:** Teachers, Coaching Directors and Head Teachers record/correct (`ATTENDANCE_RECORD`). Head Teacher gains the permission to resolve the D04 OPEN for oversight/correction. Authorized Staff and Students cannot record; Students see only their own records and summary.
  - **Periods:** institution-configurable through `/attendance/periods/`; only Head Teacher/Coaching Director can create or edit.
  - **Scope deferral:** teacher class/period assignment enforcement (BR-AT-003) is deferred until OCE-57 provides timetable assignments. Until then, an authorized teacher may record any class in their institution; this is documented, not silently ignored.
  - **Approved leave linkage:** `source_leave_application_id` is reserved as a nullable identifier until OCE-46 adds the leave model/foreign key.
  - **APIs:** `/attendance/`, `/attendance/bulk/`, `/attendance/{id}/`, `/attendance/periods/`, `/attendance/summary/`, `/students/{id}/attendance-summary/` plus institution mirrors.
  - **Audit/events:** `attendance.bulk_recorded`, `attendance.corrected`, `attendance.period.created|updated`, plus `attendance_events` history.
- **Consequences:** Attendance is usable before OCE-46/OCE-57 without inventing SMS or timetable behaviour. Teacher assignment scoping and approved-leave source linkage are explicit follow-ups. M5.19 can consume attendance states/events without provider logic here.

### D70 & OCE-41: Exam Setup Scope, Draft Lifecycle and Exam Permission Boundary

- **Context:** OCE-41 covers exam/assessment setup and scheduling metadata; marks entry, approval and publication belong to OCE-42. D06 §7 defines `exam_types` and `exams` with a status field and marks/approval tables. D04 leaves Head Teacher exam creation/editing OPEN, and D05 requires institution-configured exam types and approval requirements. The prior frontend fixture simulated marks, Bangladesh letter grades and publication, which are outside OCE-41 and include unapproved grading rules.
- **Decision:**
  - **New tenant-scoped `apps.exams`** with `ExamType` (name, `requires_head_teacher_approval`, active) and `Exam` (academic year, exam type, class, subject, title, date, maximum marks, creator membership, status) per D06 §7.1–7.2. No marks, approvals or publication models in OCE-41.
  - **Draft-only lifecycle:** OCE-41 creates and edits `DRAFT` exams. `SUBMITTED`/`APPROVED`/`REJECTED`/`PUBLISHED` remain reserved for OCE-42; no transition endpoints are exposed.
  - **Validation:** class/year/subject/type tenant integrity; class academic year must match; exam date must fall inside the academic year; maximum marks, when supplied, must be positive; duplicate definitions are rejected. No clamping or grade calculation.
  - **Permissions:** Teachers and Coaching Directors create exams; Head Teacher gains `EXAM_CREATE` to resolve the D04 OPEN for oversight and editing. Exam types are configured by Head Teacher/Coaching Director (`EXAM_CONFIG` granted to Coaching Director for coaching institutions). Teachers see only exams they created; leadership sees all. Students are denied setup access.
  - **APIs:** `/exam-types/`, `/exam-types/{id}/`, `/exams/`, `/exams/{id}/` plus institution mirrors, with filters and pagination.
  - **Audit:** `exam_type.created|updated`, `exam.created|updated`.
  - **Frontend:** exam setup workspace only; fixture marks/grades/publication removed. Students see a results-coming-soon notice until OCE-42.
- **Consequences:** OCE-42 can reference stable exam IDs, exam types and approval flags without schema rework. Grading, GPA, marks ranges and publication policy remain explicitly unresolved for OCE-42. Teacher scope is creator-based until class/period assignment data (OCE-57) exists.

### D71 & OCE-42: Marks Calculation, Approval Gate and Result Publication Policy

- **Context:** DEC-06 approves marks and percentage only — no GPA, letter grades, report cards or ranking. D05/D06 leave percentage rounding, absent semantics, incomplete marks and post-publication edits open. D07 requires publication to be a workflow action with server-side state, approval and completeness checks. The owner approved explicit rules so OCE-42 does not invent academic policy.
- **Decision:**
  - **Marks model:** `ExamMark` keyed by exam/enrollment with `entry_status` `ENTERED`, `ABSENT`, `NOT_ENTERED`, `marks_obtained`, and a stored `percentage` snapshot. Unique per exam/enrollment.
  - **Percentage:** `marks_obtained / maximum_marks × 100`, rounded half-up to **2 decimal places**, stored at entry time. If `maximum_marks` is missing, percentage stays null and publication is blocked.
  - **Absent:** `ABSENT` stores null marks and null percentage and is excluded from averages. `NOT_ENTERED` blocks submission/publication.
  - **Completeness gate:** every ACTIVE enrollment in the exam class must have `ENTERED` or `ABSENT` marks before submission or publication; an exam with maximum marks missing cannot publish entered marks.
  - **Approval:** exam types with `requires_head_teacher_approval` follow `DRAFT/REJECTED → SUBMITTED → APPROVED or REJECTED`. Approval/rejection is per exam, by Head Teacher/Coaching Director; rejection requires a comment. Rejected exams return to `DRAFT` when marks are corrected.
  - **Publication:** direct publication is allowed only for exam types without approval; otherwise the exam must be `APPROVED`. Publication is idempotent, sets `published_at`, audits `result.published` exactly once, and emits no SMS/provider call. M5.19 consumes the event/state.
  - **Immutability:** marks and exam metadata are read-only after publication. No reopening or republication workflow in Release One.
  - **Result visibility:** students see only published results for their own enrollments; staff see results for exams within their scope. No grades/GPA.
  - **Permissions:** marks entry uses `EXAM_MARKS_ENTER` (teacher own exams, leadership all); approval uses `EXAM_APPROVAL_DECIDE`; publication uses `RESULT_PUBLISH`; student result views use `RESULT_VIEW_PUBLISHED`.
- **Consequences:** Results are reproducible and policy-explicit. Percentage snapshots remain stable if calculations change later. Reopening, corrections after publication, GPA/grades, report cards and result SMS require new owner decisions. M5.19 owns notification delivery.

### D72 & OCE-46: Leave Workflow, Interim Recipient Routing and Attendance Linkage Boundary

- **Context:** DEC-06 and D04/D05 define student leave approval by any designated class teacher, Head Teacher override, teacher leave approval by Head Teacher, and no self-approval. D06 §6 defines `leave_applications`, designated `leave_recipients` and append-only `leave_decisions`. The class-teacher assignment model does not exist until OCE-57, and D05/D07 leave editing, withdrawal, reversal and attendance-linkage rules are open. The owner approved an explicit interim policy (D72).
- **Decision:**
  - **New tenant-scoped `apps.leaves`** with `LeaveApplication` (`PENDING/APPROVED/REJECTED/WITHDRAWN`), designated `LeaveRecipient` and append-only `LeaveDecision` (including override/supersedes links).
  - **Student leave routing (interim):** every ACTIVE `TEACHER`/`HEAD_TEACHER` membership in the institution is inserted as a recipient until OCE-57 provides class-teacher assignments. Any recipient may decide; Head Teacher/Coaching Director may override an existing decision. This is explicitly temporary.
  - **Teacher leave:** TEACHER applicants only; Head Teacher/Coaching Director decide; self-approval is denied.
  - **Coaching:** Coaching Director gains `LEAVE_STUDENT_DECIDE`/`LEAVE_TEACHER_DECIDE` (D04 OPEN) so coaching institutions can operate.
  - **Submission:** date order and non-empty reason required; overlapping PENDING/APPROVED applications for the same applicant are rejected; no edits after submission.
  - **Withdrawal:** the applicant may withdraw only while `PENDING`; withdrawal is audited.
  - **Decisions:** append-only; prior decisions are never overwritten. Overrides set `is_override` and link `supersedes_decision`. Rejections may include a comment.
  - **Attendance linkage:** approval does **not** rewrite attendance. `attendance_records.source_leave_application_id` remains reserved for an explicit, audit-traceable correction (OCE-40/OCE-46 boundary); no silent history rewrite.
  - **APIs:** `/leave-applications/`, detail, `approve/`, `reject/`, `withdraw/`, `history/` plus institution mirrors; scoped list for students/teachers/leadership.
  - **Audit:** `leave.submitted`, `leave.approved`, `leave.rejected`, `leave.withdrawn`; override metadata included.
- **Consequences:** Leave is usable before OCE-57 without inventing assignments. When class-teacher assignments land, recipient generation is replaced without changing the decision/history model. Attendance auto-linking remains an explicit future decision.

### D73 & OCE-57: Timetable Assignments, Scoping and Leave-Routing Replacement

- **Context:** OCE-57 adds the timetable represented by the teacher/student schedule views. D06 §5.2 defines `timetable_assignments` linked to academic year, class, subject, teacher membership, period and weekday. Attendance periods already exist (OCE-40) and are reusable. OCE-46's approved interim routing sent student leave to every teacher until class-teacher assignments existed. Weekday numbering, effective-date semantics, rooms, substitutes and attendance enforcement are not fully approved.
- **Decision:**
  - **New tenant-scoped `apps.timetables.TimetableAssignment`** referencing the existing `AttendancePeriod`; fields include academic year, class, subject, teacher membership, weekday, effective from/to. No room or co-teaching fields are invented.
  - **Weekday numbering:** ISO Monday=0 … Sunday=6 (documented and validated). Effective dates are stored and validated; no automatic expiry job.
  - **Conflict rules:** one assignment per class/weekday/period and one per teacher/weekday/period within an academic year, enforced by unique constraints. No substitute/room/overlap policy is invented.
  - **Permissions:** leadership (`CLASS_MANAGE`) creates/updates/deletes; teachers see their own assignments; students see their enrolled class schedule; other roles see none.
  - **APIs:** `/timetables/` and `/timetables/{id}/` plus institution mirrors with filters for class, teacher, period, weekday, subject and academic year.
  - **Leave integration:** student leave recipients are the distinct teachers assigned to the student's active class timetable when assignments exist. If none exist, the OCE-46 interim all-teacher routing is preserved. Head Teacher/Coaching Director override remains unchanged.
  - **Attendance:** OCE-57 supplies assignment data but does not tighten attendance teacher scope in this change; that remains a separate explicit decision to avoid changing OCE-40 behavior silently.
  - **Audit:** `timetable.created|updated|deleted`.
  - **Frontend:** new `/timetable` workspace for management and read-only teacher/student views; dashboard schedule tables now read live timetable data instead of fixtures.
- **Consequences:** Timetable management and visibility are live without inventing unresolved scheduling policies. Leave routing upgrades automatically for classes with assignments while preserving OCE-46 behavior otherwise. Attendance enforcement, rooms, substitutes and date-expiry automation require future decisions.

### D74 & OCE-53: Student Teacher-Feedback Policy and Class-Quality Observation Workflow

- **Context:** OCE-53 covers teacher feedback and observations. No canonical frontend screen existed; D02 Flow A names clarity, helpfulness, pace, conduct and effectiveness, but D05/D06/D04 leave rating scale, anonymity, visibility, moderation, cadence and observation visibility open. The owner approved an explicit Release One policy.
- **Decision:**
  - **Student feedback:** five integer ratings (1–5) for clarity, helpfulness, pace, conduct and effectiveness plus an optional comment.
  - **Cadence:** one submission per student per teacher per subject per academic year; no edits after submission.
  - **Privacy/moderation:** students see their own submissions; leadership sees identity for moderation; teachers see only APPROVED feedback with the student identity hidden, plus approved aggregates. Feedback requires leadership moderation before teacher visibility.
  - **Class-quality observations:** Head Teacher/Coaching Director create observations with the D02 Flow B fields (regularity, punctuality, syllabus progress, observations, improvement plan). No numeric teacher scores, rankings or HR processes are introduced.
  - **Observation visibility:** leadership and the observed teacher only; the observed teacher may add one written response, preserved and audited. Students never see observations.
  - **Permissions:** students use `FEEDBACK_TEACHER_SUBMIT`; Head Teacher uses `FEEDBACK_MODERATE` and `CLASS_QUALITY_REVIEW_CREATE`. Coaching Director moderation/observations remain denied per existing PERM-T020; enabling them requires a separate D04 decision.
  - **APIs:** `/feedback/teacher/`, `/feedback/teacher/summary/`, `/feedback/teacher/{id}/moderate/`, `/feedback/observations/`, `/feedback/observations/{id}/`, `/feedback/observations/{id}/respond/` plus institution mirrors.
  - **Audit:** `feedback.submitted`, `feedback.moderated`, `observation.created`, `observation.responded`.
  - **Frontend:** new `/feedback` workspace with student submission, teacher anonymized summary/observation responses, and leadership moderation/observation creation.
- **Consequences:** Feedback is usable without inventing HR scoring or public rankings. Anonymity is enforced at serialization and by role-scoped queries. Student-feedback edits, appeals, exports and moderation reversal remain future decisions. Coaching Director access to moderation/observations is explicitly deferred rather than changing PERM-T020.

### D75 & OCE-51: Student CSV Import Columns, Validation and Atomic Commit Policy

- **Context:** OCE-51 requires a safe student CSV import. No canonical frontend import screen existed, and API-OQ-013 leaves preview/partial-import policy open. Student profile fields, enrollment rules, guardians and tenant boundaries are already approved by OCE-38/D05/D06. The owner approved the template and atomic behavior for Release One.
- **Decision:**
  - **Template columns:** `student_id`, `name_bn`, `name_en`, `class_code` are required; `admission_number`, `phone_number`, `roll_number`, `guardian_name`, `guardian_phone`, `guardian_relationship`, `address` are optional.
  - **Scope:** active academic year is required; `class_code` resolves an active institution class by code or name; all matching and creation are institution-scoped.
  - **Validation:** required fields, duplicate `student_id`/`admission_number` within the file, existing institution records, unknown/archived class, UTF-8 encoding, 2 MB/2,000-row limits. Errors are returned by CSV row before any write.
  - **Atomic commit:** if any row is invalid, no students are created. No partial import in Release One. A successful commit creates students/enrollments/guardian links through the existing `StudentService` contracts and audits `student.imported`.
  - **Permissions:** existing student management rules (Head Teacher, Coaching Director, Authorized Staff); teachers/students denied.
  - **Frontend:** Students workspace adds CSV selection, validation preview with row errors, and explicit commit; no silent fixture fallback.
- **Consequences:** Imports are safe and reversible by validation first. Large asynchronous imports and partial-success semantics remain future work if needed. Duplicate matching uses existing student/admission identifiers; phone matching is left to existing account resolution.

### D76 & OCE-52: Teacher CSV Import Columns, Account Linking and Atomic Commit Policy

- **Context:** OCE-52 requires teacher CSV import and D49 explicitly deferred employee-code CSV conventions to this issue. Teacher identity/linking already exists in `TeacherService` (resolve/create User by normalized phone, create active TEACHER/HEAD_TEACHER membership, create profile, optional employee code/designation). No canonical frontend import screen existed.
- **Decision:**
  - **Template columns:** `name_bn`, `name_en`, `phone_number` required; `role`, `employee_code`, `designation` optional (`role` defaults to TEACHER and must be TEACHER/HEAD_TEACHER).
  - **Account linking:** reuse `TeacherService.create_teacher`; resolve an existing User by normalized phone or create a credential-less identity, create/reuse the active membership, and create the profile. No authentication or PIN/OTP creation.
  - **Validation:** required bilingual names and phone, valid Bangladeshi phone, role allowlist, duplicate phone within file, existing active teacher phone, duplicate employee code within file and per institution, UTF-8, 2 MB/2,000-row limits.
  - **Atomic commit:** any invalid row blocks all writes; no partial import. Audit `teacher.imported`.
  - **Permissions:** existing `TEACHER_RECORD_MANAGE` (Head Teacher/Coaching Director); teachers and staff denied.
  - **No subject column:** teacher-subject specialisations remain managed by the existing teacher/subject APIs; CSV import does not invent a subject assignment syntax.
  - **Frontend:** teacher directory adds CSV selection, validation preview with row errors, explicit commit and refresh.
- **Consequences:** Teacher import follows M3 identity contracts and is tenant-safe. Partial/async imports and subject-list import remain future work.

### D77 & OCE-49: Release One Reporting Metrics, Attendance Formula and Monthly Guardian Report Contract

- **Context:** OCE-49 must report only approved metrics. The existing frontend contained letter-grade distribution, GPA, pass rate and top-performer figures that conflict with DEC-06/D71 (marks and percentage only). D05/D07 leave attendance-report contents and the rate denominator open. The owner approved the Release One reporting policy.
- **Decision:**
  - **Allowed metrics:** attendance counts/rates, average published marks **percentage**, and marks-entry coverage by exam/class/subject.
  - **Excluded:** letter grades, GPA, grade distributions, pass/fail rates, rankings/top performers, year-over-year comparisons, class/subject comparisons.
  - **Attendance percentage:** `Present ÷ (Present + Absent + Approved Leave) × 100`, rounded half-up to 2 decimals.
  - **Monthly guardian report fields:** student name and ID, class, reporting month, recorded periods, present, absent, approved leave, attendance percentage. Calendar month in `Asia/Dhaka`.
  - **Event/data boundary:** OCE-49 exposes on-demand report data; M5.19 owns SMS delivery, scheduling and missing-guardian handling. No SMS logic here.
  - **Visibility:** Head Teacher, Coaching Director and Assistant Head Teacher (via HEAD_TEACHER membership) only. No other roles.
  - **Export:** CSV only; PDF/Excel deferred.
  - **Generation:** on-demand API; no scheduled job.
  - **APIs:** `/reports/summary/`, `/reports/attendance/monthly/` plus institution mirrors. Monthly report access audits `report.monthly_viewed`.
- **Consequences:** Reports are reproducible from approved data and never invent grading. Term filters, student analytics graphs, comparisons and scheduled exports require future decisions.

### D78 & OCE-148: Class-Subject Curriculum, Multi-Teacher Eligibility and Timetable Time-Overlap Policy

- **Context:** UAT found that subjects are institution-wide catalogue rows with no class link, teacher-subject specialisations have no class dimension, and timetable conflicts are enforced only for the exact same period. D54 deferred `class_subjects` to OCE-57, and D73 explicitly declined to invent co-teaching or overlap policy. The owner approved a class-first curriculum with real time-overlap validation, amending D54 and D73 for this scope.
- **Decision:**
  - **Class-subject link:** add `ClassSubject(institution, academic_class, subject, is_active)` unique per institution/class/subject. `Subject` remains a single shared catalogue row; linking never duplicates it, so the same subject is reused across classes.
  - **Teacher eligibility:** add `ClassSubjectTeacher(institution, class_subject, teacher_membership, is_active)` unique per institution/class-subject/teacher. Multiple teachers may be eligible for the same class-subject; the schedule is not stored here.
  - **Single schedule source:** weekday/period remain only on `TimetableAssignment`. Teacher assignment cards show a read-only timetable summary; no duplicated schedule fields.
  - **Class is mandatory:** class-subject creation and teacher assignment require a class; the UI blocks subject creation/linking without one.
  - **Backward compatibility:** existing timetable rows are backfilled into class-subject links and teacher eligibility during migration. No timetable row is deleted or rewritten.
  - **Curriculum enforcement:** timetable create/update requires an active class-subject link and an active teacher eligibility row for that link.
  - **Overlap policy:** reject any partial or exact overlap of actual period start/end times for the teacher across the institution and for the class on the same weekday, within overlapping effective-date ranges and the same academic year. Open-ended effective ranges are unbounded.
  - **Concurrency:** create/update run in a transaction that locks the class and teacher membership in a consistent order, then re-checks overlap before writing.
  - **Error contract:** validation errors keep HTTP 400 and name the teacher or class, weekday, and both overlapping time ranges. Deactivation/unassignment with dependent timetable rows returns HTTP 409 with the affected entries in `error.details.affected_entries`; nothing is silently removed.
  - **Permissions:** read uses `SUBJECT_VIEW`; create, link, deactivate and teacher assignment use `SUBJECT_MANAGE` (Head Teacher, Coaching Director, Authorized Staff). Teachers read only; students denied.
  - **Audit:** `class_subject.created`, `class_subject.updated`, `class_subject.teacher.assigned`, `class_subject.teacher.unassigned`.
- **Consequences:** Class curricula are explicit and reusable, multi-teacher co-teaching is representable without inventing room/substitute rules, and partial overlaps are rejected server-side. Historical timetable data is preserved. Rooms, substitutes and automatic rescheduling remain future work.

### D79 & OCE-149: Plan-Based Private Storage Allowances and Upload Quota Enforcement

- **Context:** D59/OCE-50 explicitly deferred per-plan storage limits and usage counters in Release One. UAT requires real allowances, visible usage and backend enforcement across documents, notes and general uploads. The owner approved a storage mapping over existing plans without creating or renaming plans or changing prices.
- **Decision:**
  - **Allowances:** no active plan = 100 MB (Free); BASIC = 1 GB; STANDARD = 5 GB; PREMIUM = 10 GB; COACHING_CENTER = 1 GB. Existing plan codes, names and prices are unchanged.
  - **Plan fields:** add `storage_limit_bytes` and `unlimited_storage` to `Plan`, mirroring the existing student-limit semantics. Seeded by data migration for the approved codes.
  - **Usage:** `GET /subscriptions/entitlements/` exposes `storage {used_bytes, limit_bytes, remaining_bytes, unlimited, plan, source}`. Usage is the sum of non-deleted `StoredFile.size_bytes` for the institution; soft deletion reduces usage immediately and tenant isolation applies to every query.
  - **Enforcement:** `FileStorageService.store_file` checks the quota after validation and before writing any bytes. The institution row and active plan assignment are locked in the caller's transaction, so concurrent uploads cannot both consume the remaining allowance. Over-limit uploads return HTTP 409 `STORAGE_QUOTA_EXCEEDED` with used/limit/required/remaining/plan.
  - **Coverage:** documents, class notes and general file uploads all pass through `store_file`; no separate quota path is allowed.
  - **Frontend:** Settings → Entitlements and the documents header show used/limit/remaining from the real snapshot; over-limit upload errors surface the backend message.
- **Consequences:** Storage limits are data-driven and cannot be bypassed by client-side checks. Quota is enforced at upload time and recalculated from file records, so there are no drifting counters. Per-category allowances, archival tiers and paid storage add-ons remain future work.
