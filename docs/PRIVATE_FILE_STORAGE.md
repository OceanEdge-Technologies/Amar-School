# Private File Storage, Upload Validation, and Secure Retrieval (M4.2, OCE-72)

**Issue:** [OCE-72](https://linear.app/oceanedge/issue/OCE-72/m42-private-file-storage-and-secure-uploaddownload)  
**Milestone:** M4 — Async Workflows, Integrations & Operational Foundations  
**Document Version:** 1.0  
**Authority:** D15, D23, D04 (Section 6.4), D06 (Section 8.1), D08 (Section 7)  

---

## 1. Architectural Scope & Objectives

The Private File Storage subsystem provides a cloud-agnostic, tenant-isolated file management foundation for Amar School. It manages academic artifacts (e.g. class notes and study guides) and restricted student records (e.g. birth registration copies and certificates).

### Key Invariants
- **Zero Public Exposure:** Raw storage keys and direct filesystem/bucket URLs are never exposed in public REST responses. Every file access requires explicit server-side authorization and issues time-limited, expiring signed URLs (15 minutes).
- **Vendor Portability (D15):** The system relies on a pluggable storage interface (`BaseStorageService`), using local HMAC-signed URLs for zero-cost local development/testing and S3-compatible pre-signed URLs for production (AWS S3, Cloudflare R2, MinIO, or Wasabi) without cloud vendor lock-in.
- **Deep Content Validation & Anti-Polyglot Defense:** Files are strictly validated against category size limits, extension allowlists, and raw binary magic-byte headers, preventing executable masquerading (e.g. `.exe` disguised as `.pdf`).
- **Path Traversal Prevention:** Storage keys are generated server-side using the format `institutions/<institution_id>/<category>/<YYYY>/<MM>/<uuid>_<filename>`, stripping all directory traversal sequences (`../`, `..\`) and null bytes.
- **Strict Role & Object Permissions (D04 Section 6.4):** Enforces fine-grained permission boundaries. Restricted student documents can be viewed and uploaded by Head Teachers and Authorized Staff; deletion is restricted strictly to Head Teachers. Teachers and students are blocked from deleting restricted records.
- **Structured Audit Logging:** Emits tamper-resistant audit logs (`file.uploaded`, `file.download_url_generated`, `file.deleted`, `file.physically_purged`) for full traceability.
- **Asynchronous Lifecycle Cleanup:** Soft-deleted files are purged after a 30-day retention window by a scheduled Celery worker task.

---

## 2. Storage Provider Abstraction & Portability

Defined in `apps.common.storage`:

```text
               ┌───────────────────────────────┐
               │      BaseStorageService       │
               │          (Interface)          │
               └──────────────┬────────────────┘
                              │
             ┌────────────────┴────────────────┐
             ▼                                 ▼
┌───────────────────────────────┐ ┌───────────────────────────────┐
│     LocalStorageAdapter       │ │       S3StorageAdapter        │
│  - HMAC-SHA256 Signed URLs    │ │  - S3 Pre-Signed GET URLs     │
│  - Protected Local Media Root │ │  - Compatible with AWS/R2/    │
│  - Zero-Cost Dev & Testing    │ │    MinIO without lock-in      │
└───────────────────────────────┘ └───────────────────────────────┘
```

### Configuration Settings
- `STORAGE_BACKEND_TYPE`: `"local"` (default) or `"s3"`.
- `PRIVATE_MEDIA_ROOT`: Filesystem directory for local storage.
- `AWS_STORAGE_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_ENDPOINT_URL`: S3-compatible configuration.

---

## 3. Upload Validation & Content Integrity

Implemented in `apps.common.storage.validators.validate_file_upload`:

### 3.1 Size Limits
- **Restricted Student Documents (`restricted_document`):** Max 5 MB (5,242,880 bytes).
- **Class Notes (`class_note`):** Max 10 MB (10,485,760 bytes).
- **General Attachments (`general`):** Max 10 MB (10,485,760 bytes).

### 3.2 Prohibited Extensions
The following extensions are strictly rejected across all categories:
`.exe`, `.bat`, `.cmd`, `.sh`, `.bash`, `.py`, `.js`, `.mjs`, `.php`, `.html`, `.htm`, `.svg`, `.xml`, `.jar`, `.msi`, `.dll`, `.com`, `.scr`, `.vbs`, `.vbe`, `.apk`, `.bin`, `.app`, `.cgi`, `.pl`, `.rb`, `.ps1`.

### 3.3 Permitted Formats & Binary Magic Signatures

| Category | Extension | Expected MIME Type | Magic Header Signature |
| :--- | :--- | :--- | :--- |
| Document | `.pdf` | `application/pdf` | `b"%PDF-"` |
| Document | `.docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `b"PK\x03\x04"` |
| Document | `.doc` | `application/msword` | `b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"` |
| Image | `.jpg`, `.jpeg` | `image/jpeg` | `b"\xff\xd8\xff"` |
| Image | `.png` | `image/png` | `b"\x89PNG\r\n\x1a\n"` |
| Image | `.webp` | `image/webp` | `b"RIFF" ... b"WEBP"` |
| Data | `.xlsx` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` | `b"PK\x03\x04"` |
| Data | `.csv` | `text/csv` | Valid UTF-8, no binary nulls, no executable magic |
| Text | `.txt` | `text/plain` | Valid UTF-8, no binary nulls, no executable magic |

### 3.4 Cryptographic Checksum
During upload stream validation, SHA-256 hash is computed incrementally across chunks and saved in `StoredFile.checksum_sha256` for integrity auditing and duplicate detection.

---

## 4. Safe Storage Key Generation

Generated by `apps.common.storage.validators.generate_safe_storage_key`:

```
institutions/<institution_id>/<category>/<YYYY>/<MM>/<12-char-uuid>_<sanitized_filename>
```

**Security Guarantees:**
1. **Tenant Separation:** All objects are isolated within their owning institution's key prefix (`institutions/<inst_id>/`).
2. **Directory Traversal Scrubbing:** Filenames are stripped of path components, null bytes, and non-printable characters via `sanitize_filename`.
3. **Collision Resistance:** A random hex UUID prefix ensures uniqueness even when identical filenames are uploaded simultaneously.

---

## 5. Database Model Schema (`stored_files`)

Derived from D06 (Section 8.1):

```python
class StoredFile(TenantScopedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    storage_key = models.CharField(max_length=500, unique=True, db_index=True)
    original_filename = models.CharField(max_length=255)
    file_category = models.CharField(max_length=50, choices=FileCategory.choices)
    detected_mime_type = models.CharField(max_length=150)
    size_bytes = models.PositiveBigIntegerField()
    checksum_sha256 = models.CharField(max_length=64, blank=True, null=True, db_index=True)
    uploaded_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
    uploaded_by_membership = models.ForeignKey(InstitutionMembership, null=True, on_delete=models.SET_NULL)
    description = models.TextField(blank=True, default="")
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    deleted_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
```

**Indexes:**
- `(institution, file_category, created_at)`
- `(institution, is_deleted, created_at)`
- `storage_key` (unique, db_index)

---

## 6. Role & Object-Level Permissions Matrix

Governed by D04 Section 5 and Section 6.4:

| Action / Category | Student | Teacher | Head Teacher | Coaching Director | Authorized Staff |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Upload Restricted Doc** | Denied | Denied | Allowed | Denied | Allowed |
| **View/Download Restricted Doc** | Denied | Denied | Allowed | Denied | Allowed |
| **Delete Restricted Doc** | Denied | Denied | **Allowed** | Denied | **Denied (403)** |
| **Upload Class Note** | Denied | Allowed | Allowed | Allowed | Denied |
| **View/Download Class Note** | Allowed | Allowed | Allowed | Allowed | Denied |
| **Delete Class Note** | Denied | Uploader only | Allowed | Allowed | Denied |
| **Upload General Attachment** | Denied | Allowed | Allowed | Allowed | Allowed |

---

## 7. REST API Endpoints

All endpoints require authentication and an active membership in the target institution.

### 7.1 List Stored Files
- **Endpoint:** `GET /api/v1/institutions/<institution_id>/files/`
- **Query Parameters:** `?category=class_note|restricted_document|general`
- **Behavior:** Automatically filters categories based on the user's role (e.g. students never see restricted documents). Explicit query parameter requests exceeding role capabilities return `403 Forbidden`.

### 7.2 Upload File
- **Endpoint:** `POST /api/v1/institutions/<institution_id>/files/upload/`
- **Content-Type:** `multipart/form-data`
- **Payload:**
  - `file`: Binary file stream
  - `file_category`: `"restricted_document" | "class_note" | "general"`
  - `description`: Optional text
- **Response (201 Created):**
  ```json
  {
    "id": "c1f7a0b5-7798-4c91-944a-a0352efdfb3b",
    "original_filename": "birth_certificate.pdf",
    "file_category": "restricted_document",
    "detected_mime_type": "application/pdf",
    "size_bytes": 1048576,
    "checksum_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "description": "Student Birth Registration",
    "uploaded_by_id": 101,
    "uploaded_by_phone": "01711000101",
    "created_at": "2026-11-15T10:00:00Z",
    "updated_at": "2026-11-15T10:00:00Z"
  }
  ```
  *(Note: Internal `storage_key` is strictly omitted).*

### 7.3 Retrieve Metadata
- **Endpoint:** `GET /api/v1/institutions/<institution_id>/files/<id>/`
- **Response (200 OK):** Public file metadata.

### 7.4 Delete File (Soft Delete)
- **Endpoint:** `DELETE /api/v1/institutions/<institution_id>/files/<id>/`
- **Response:** `204 No Content`
- **Behavior:** Marks record as `is_deleted=True`, sets `deleted_at=now()` and `deleted_by=user`.

### 7.5 Generate Presigned Download URL
- **Endpoint:** `GET /api/v1/institutions/<institution_id>/files/<id>/download/`
- **Response (200 OK):**
  ```json
  {
    "file_id": "c1f7a0b5-7798-4c91-944a-a0352efdfb3b",
    "download_url": "http://localhost:8000/api/v1/media/private/institutions/1/restricted_document/2026/11/a4f1_cert.pdf?expires=1794740100&sig=4f1a...&filename=birth_certificate.pdf",
    "expires_in": 900,
    "expires_at": "2026-11-15T10:15:00Z",
    "original_filename": "birth_certificate.pdf",
    "file_category": "restricted_document",
    "size_bytes": 1048576
  }
  ```

---

## 8. Background Lifecycle Purge Task

Implemented in `apps.common.storage.tasks.cleanup_soft_deleted_files_task`:
- Runs periodically on the `bulk` Celery priority queue.
- Queries `StoredFile.all_objects.filter(is_deleted=True, deleted_at__lte=cutoff)` with a default retention threshold of 30 days.
- Deletes physical objects from the active storage adapter and deletes the database record.
- Emits structured audit event `file.physically_purged`.

---

## 9. Verification & Test Suite

The test suite in `apps/common/tests/test_storage.py` provides 41 automated tests:

| Test Group | Count | Validated Behavior |
| :--- | :--- | :--- |
| **Low-Level Adapters** | 9 | `LocalStorageAdapter`, `S3StorageAdapter`, HMAC signing, URL tampering rejection, path traversal rejection, factory selection. |
| **Validation & Key Gen** | 15 | All permitted extensions & magic headers (PDF, JPEG, PNG, WEBP, DOCX, DOC, XLSX, CSV, TXT), prohibited extension blocking (`.exe`, `.sh`, `.py`, `.svg`), magic byte mismatch rejection, 5MB/10MB category size limits, filename sanitization, safe key formatting. |
| **Service Layer** | 4 | `store_file`, storage failure rollback, `get_presigned_download_url`, `soft_delete_file`, and audit logging. |
| **REST API & Permissions** | 9 | Unauthenticated 401, cross-tenant 403, upload permissions per role, delete restricted document permissions (Head Teacher allowed; Authorized Staff/Teacher denied with 403), class note ownership deletion, presigned download link end-to-end download flow, student listing role-filtering. |
| **Background Cleanup Task** | 1 | Celery purge task verifies physical deletion of expired soft-deleted files while retaining recent and active records. |
