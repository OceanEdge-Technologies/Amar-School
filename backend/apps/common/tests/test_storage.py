"""Automated unit and integration tests for Private File Storage (M4.2, OCE-72).

Derived from:
- D06 Database Design Section 8.1 (stored_files)
- D04 Roles and Permissions Section 5 & 6.4 (STUDENT_DOCUMENT_*, NOTE_*)
- D08 Authentication and Security Section 7
- D15 StorageService Abstraction & Pre-Signed Private Object Retrieval
- PRD FR-026, FR-029, FR-031, NFR-003, AUTHZ-001, AUTHZ-002
"""

from __future__ import annotations

import io
import shutil
import tempfile
import time
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

import pytest
from django.core.exceptions import ImproperlyConfigured, ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory, SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.audit.models import AuditEvent
from apps.common.storage import (
    FileCategory,
    FileStorageService,
    LocalStorageAdapter,
    S3StorageAdapter,
    StorageOperationError,
    StoredFile,
    cleanup_soft_deleted_files_task,
    generate_safe_storage_key,
    get_storage_service,
    validate_file_upload,
)
from apps.common.storage.validators import sanitize_filename
from apps.common.storage.views import private_file_download_view
from apps.institutions.context import clear_current_tenant
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import InstitutionMembership, User, UserRole

# Valid dummy binary payloads matching expected magic bytes
VALID_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
VALID_JPEG_BYTES = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00\xff\xdb"
VALID_PNG_BYTES = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06"
VALID_WEBP_BYTES = b"RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00\x90\x00\x00\x9d\x01\x2a"
VALID_DOCX_BYTES = b"PK\x03\x04\x14\x00\x06\x00\x08\x00\x00\x00!\x00"
VALID_XLSX_BYTES = b"PK\x03\x04\x14\x00\x06\x00\x08\x00\x00\x00!\x00"
VALID_DOC_BYTES = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1\x00\x00\x00\x00"
VALID_TXT_BYTES = b"Amar School Class Note: Fundamentals of Mathematics."
VALID_CSV_BYTES = b"roll,name,score\n1,Rahim,85\n2,Karim,90\n"

# Malicious disguised headers
DISGUISED_EXE_BYTES = b"MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff"
DISGUISED_ELF_BYTES = b"\x7fELF\x02\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00"
DISGUISED_HTML_BYTES = b"<html><script>alert('xss')</script></html>"


# =============================================================================
# 1. Low-Level Storage Adapter Unit Tests (SimpleTestCase)
# =============================================================================


class StorageAdapterUnitTests(SimpleTestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp()
        self.adapter = LocalStorageAdapter(base_dir=Path(self.temp_dir))

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_save_and_retrieve_file(self):
        """LocalStorageAdapter writes files and confirms existence."""
        stream = io.BytesIO(b"Hello Amar School Private Document")
        path = self.adapter.save_file(stream, "students/101/birth_cert.pdf")

        self.assertEqual(path, "students/101/birth_cert.pdf")
        self.assertTrue(self.adapter.file_exists(path))

    def test_delete_file(self):
        """Deleting a saved file removes it from disk."""
        stream = io.BytesIO(b"Temporary file")
        path = self.adapter.save_file(stream, "temp/doc.txt")
        self.assertTrue(self.adapter.file_exists(path))

        deleted = self.adapter.delete_file(path)
        self.assertTrue(deleted)
        self.assertFalse(self.adapter.file_exists(path))

    def test_path_traversal_prevention(self):
        """Path traversal attempts are rejected."""
        stream = io.BytesIO(b"Malicious attempt")
        with self.assertRaises(ValueError) as ctx:
            self.adapter.save_file(stream, "../../../etc/passwd")
        self.assertIn("Path traversal detected", str(ctx.exception))

    def test_hmac_signature_generation_and_verification(self):
        """Valid HMAC signatures verify correctly; expired or tampered signatures fail."""
        file_path = "notes/class8_math.pdf"
        expires_at = int(time.time()) + 600
        signature = self.adapter.create_signature(file_path, expires_at)

        # Valid signature
        self.assertTrue(self.adapter.verify_signature(file_path, expires_at, signature))

        # Tampered file path
        self.assertFalse(self.adapter.verify_signature("notes/other.pdf", expires_at, signature))

        # Expired timestamp
        past_expires = int(time.time()) - 10
        past_sig = self.adapter.create_signature(file_path, past_expires)
        self.assertFalse(self.adapter.verify_signature(file_path, past_expires, past_sig))

    def test_generate_presigned_url_structure(self):
        """Generated URL contains clean path, expiration, signature, and optional filename."""
        url = self.adapter.generate_presigned_url(
            "documents/cert.pdf", expires_in=300, download_name="Official_Cert.pdf"
        )
        self.assertIn("/api/v1/media/private/documents/cert.pdf?", url)
        self.assertIn("expires=", url)
        self.assertIn("sig=", url)
        self.assertIn("filename=Official_Cert.pdf", url)

    def test_factory_returns_correct_adapter(self):
        """get_storage_service() respects settings."""
        with override_settings(STORAGE_BACKEND_TYPE="local"):
            adapter = get_storage_service()
            self.assertIsInstance(adapter, LocalStorageAdapter)

        with override_settings(
            STORAGE_BACKEND_TYPE="s3",
            AWS_STORAGE_BUCKET_NAME="amar-school-bucket",
            AWS_ACCESS_KEY_ID="test_key",
            AWS_SECRET_ACCESS_KEY="test_secret",
        ):
            adapter = get_storage_service()
            self.assertIsInstance(adapter, S3StorageAdapter)

    def test_s3_adapter_requires_bucket(self):
        """S3StorageAdapter raises ImproperlyConfigured if bucket is missing."""
        with override_settings(AWS_STORAGE_BUCKET_NAME=None):
            with self.assertRaises(ImproperlyConfigured):
                S3StorageAdapter(bucket_name=None)


class DirectPrivateFileDownloadViewTests(SimpleTestCase):
    def setUp(self):
        self.temp_dir = tempfile.mkdtemp()
        self.factory = RequestFactory()

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_download_missing_or_invalid_signature(self):
        """Requests without valid signatures are rejected with 403."""
        request = self.factory.get("/api/v1/media/private/test.pdf")
        response = private_file_download_view(request, "test.pdf")
        self.assertEqual(response.status_code, 403)

    def test_download_expired_signature(self):
        """Expired link returns 403 Forbidden."""
        expires = int(time.time()) - 30
        sig = LocalStorageAdapter.create_signature("test.pdf", expires)
        request = self.factory.get(f"/api/v1/media/private/test.pdf?expires={expires}&sig={sig}")
        response = private_file_download_view(request, "test.pdf")
        self.assertEqual(response.status_code, 403)

    def test_download_valid_file_success(self):
        """Valid signed URL serves the file as an attachment with private cache headers."""
        adapter = LocalStorageAdapter(base_dir=Path(self.temp_dir))
        file_path = adapter.save_file(io.BytesIO(b"Confidential Report"), "reports/q1.txt")

        expires = int(time.time()) + 300
        sig = LocalStorageAdapter.create_signature(file_path, expires)

        with override_settings(PRIVATE_MEDIA_ROOT=Path(self.temp_dir)):
            request = self.factory.get(
                f"/api/v1/media/private/{file_path}?expires={expires}&sig={sig}&filename=CustomName.txt"
            )
            response = private_file_download_view(request, file_path)

            self.assertEqual(response.status_code, 200)
            self.assertIn("private, no-cache", response["Cache-Control"])
            self.assertIn('attachment; filename="CustomName.txt"', response["Content-Disposition"])


# =============================================================================
# 2. File Validation & Key Generation Tests
# =============================================================================


class TestFileValidation:
    def test_sanitize_filename(self):
        """Directory traversal and dangerous characters are scrubbed."""
        assert sanitize_filename("../../../etc/passwd") == "passwd"
        assert sanitize_filename("..\\..\\windows\\system32\\cmd.exe") == "cmd.exe"
        assert sanitize_filename("my file (1) [final]!.pdf") == "my_file_1_final.pdf"
        assert sanitize_filename("clean_document.pdf") == "clean_document.pdf"
        assert sanitize_filename("") == "unnamed_file"

    def test_safe_storage_key_generation(self):
        """Storage key embeds institution, category, date and avoids collisions."""
        key = generate_safe_storage_key(12, FileCategory.RESTRICTED_DOCUMENT, "birth_cert.pdf")
        assert key.startswith("institutions/12/restricted_document/")
        assert key.endswith("_birth_cert.pdf")
        assert "../" not in key

    @pytest.mark.parametrize(
        "filename,payload,expected_mime",
        [
            ("document.pdf", VALID_PDF_BYTES, "application/pdf"),
            ("photo.jpg", VALID_JPEG_BYTES, "image/jpeg"),
            ("photo.jpeg", VALID_JPEG_BYTES, "image/jpeg"),
            ("image.png", VALID_PNG_BYTES, "image/png"),
            ("graphic.webp", VALID_WEBP_BYTES, "image/webp"),
            (
                "notes.docx",
                VALID_DOCX_BYTES,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ),
            ("archive.doc", VALID_DOC_BYTES, "application/msword"),
            (
                "grades.xlsx",
                VALID_XLSX_BYTES,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
            ("data.csv", VALID_CSV_BYTES, "text/csv"),
            ("readme.txt", VALID_TXT_BYTES, "text/plain"),
        ],
    )
    def test_validate_allowed_file_types(self, filename, payload, expected_mime):
        """All allowed document, image, and sheet formats pass validation."""
        file_obj = io.BytesIO(payload)
        file_obj.name = filename
        clean_name, mime, size, checksum = validate_file_upload(
            file_obj=file_obj,
            category=FileCategory.GENERAL,
        )
        assert clean_name == filename
        assert mime == expected_mime
        assert size == len(payload)
        assert len(checksum) == 64

    def test_prohibited_extensions_rejected(self):
        """Executables, shell scripts, and active scripts are strictly rejected."""
        prohibited = [
            "virus.exe",
            "script.sh",
            "payload.py",
            "exploit.js",
            "backdoor.php",
            "vector.svg",
            "batch.bat",
        ]
        for name in prohibited:
            f = io.BytesIO(b"some content")
            f.name = name
            with pytest.raises(ValidationError) as exc:
                validate_file_upload(f, FileCategory.GENERAL)
            assert "prohibited" in str(exc.value)

    def test_magic_bytes_mismatch_rejected(self):
        """Executable disguised with .pdf extension is rejected."""
        disguised_file = io.BytesIO(DISGUISED_EXE_BYTES)
        disguised_file.name = "fake.pdf"
        with pytest.raises(ValidationError) as exc:
            validate_file_upload(disguised_file, FileCategory.RESTRICTED_DOCUMENT)
        assert "content does not match" in str(exc.value)

    def test_empty_file_rejected(self):
        """Empty 0-byte file is rejected."""
        empty_file = io.BytesIO(b"")
        empty_file.name = "empty.pdf"
        with pytest.raises(ValidationError) as exc:
            validate_file_upload(empty_file, FileCategory.CLASS_NOTE)
        assert "Cannot upload an empty file" in str(exc.value)

    def test_restricted_document_size_limit_5mb(self):
        """Restricted student document exceeding 5 MB is rejected."""
        f_oversize = io.BytesIO(VALID_PDF_BYTES + b"0" * (5 * 1024 * 1024))
        f_oversize.name = "big_cert.pdf"
        with pytest.raises(ValidationError) as exc:
            validate_file_upload(f_oversize, FileCategory.RESTRICTED_DOCUMENT)
        assert "exceeds maximum allowed size of 5 MB" in str(exc.value)

    def test_class_note_size_limit_10mb(self):
        """Class note exceeding 10 MB is rejected."""
        f_oversize = io.BytesIO(VALID_PDF_BYTES + b"0" * (10 * 1024 * 1024))
        f_oversize.name = "big_note.pdf"
        with pytest.raises(ValidationError) as exc:
            validate_file_upload(f_oversize, FileCategory.CLASS_NOTE)
        assert "exceeds maximum allowed size of 10 MB" in str(exc.value)


# =============================================================================
# 3. Database & Service Layer Tests
# =============================================================================


@pytest.fixture
def institutions_and_users():
    clear_current_tenant()
    school_a = Institution.objects.create(
        name="Agrani High School",
        code="agrani-storage",
        institution_type=InstitutionType.SCHOOL,
    )
    school_b = Institution.objects.create(
        name="Barisal Collegiate School",
        code="barisal-storage",
        institution_type=InstitutionType.SCHOOL,
    )

    head_teacher = User.objects.create_user(
        phone_number="01711000101", pin="5829", name="Head Teacher"
    )
    ht_mem = InstitutionMembership.objects.create(
        institution=school_a, user=head_teacher, role=UserRole.HEAD_TEACHER
    )

    teacher = User.objects.create_user(phone_number="01711000102", pin="5829", name="Teacher User")
    teacher_mem = InstitutionMembership.objects.create(
        institution=school_a, user=teacher, role=UserRole.TEACHER
    )

    staff = User.objects.create_user(
        phone_number="01711000103", pin="5829", name="Authorized Staff"
    )
    staff_mem = InstitutionMembership.objects.create(
        institution=school_a, user=staff, role=UserRole.AUTHORIZED_STAFF
    )

    student = User.objects.create_user(phone_number="01711000104", pin="5829", name="Student User")
    student_mem = InstitutionMembership.objects.create(
        institution=school_a, user=student, role=UserRole.STUDENT
    )

    # User in School B for tenant isolation testing
    school_b_ht = User.objects.create_user(
        phone_number="01711000105", pin="5829", name="School B Head Teacher"
    )
    b_ht_mem = InstitutionMembership.objects.create(
        institution=school_b, user=school_b_ht, role=UserRole.HEAD_TEACHER
    )

    return {
        "school_a": school_a,
        "school_b": school_b,
        "head_teacher": head_teacher,
        "ht_mem": ht_mem,
        "teacher": teacher,
        "teacher_mem": teacher_mem,
        "staff": staff,
        "staff_mem": staff_mem,
        "student": student,
        "student_mem": student_mem,
        "school_b_ht": school_b_ht,
        "b_ht_mem": b_ht_mem,
    }


@pytest.mark.django_db
class TestFileStorageService:
    def test_store_file_success_and_audit(self, institutions_and_users, tmp_path):
        """store_file validates, writes object, creates metadata record, and records audit event."""
        env = institutions_and_users
        school = env["school_a"]
        user = env["head_teacher"]
        membership = env["ht_mem"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            file_stream = io.BytesIO(VALID_PDF_BYTES)
            file_stream.name = "test_document.pdf"

            stored = FileStorageService.store_file(
                file_obj=file_stream,
                institution=school,
                category=FileCategory.RESTRICTED_DOCUMENT,
                actor_user=user,
                actor_membership=membership,
                description="Birth Registration Record",
            )

            assert stored.id is not None
            assert stored.original_filename == "test_document.pdf"
            assert stored.file_category == FileCategory.RESTRICTED_DOCUMENT
            assert stored.detected_mime_type == "application/pdf"
            assert stored.size_bytes == len(VALID_PDF_BYTES)
            assert stored.uploaded_by == user
            assert not stored.is_deleted

            # Verify audit trail
            audit_events = AuditEvent.all_objects.filter(
                institution_id=school.id,
                action_code="file.uploaded",
                entity_id=str(stored.id),
            )
            assert audit_events.count() == 1
            ev = audit_events.first()
            assert ev.metadata["filename"] == "test_document.pdf"
            assert ev.metadata["category"] == FileCategory.RESTRICTED_DOCUMENT

    def test_store_file_backend_failure_raises_error(self, institutions_and_users):
        """Storage backend exception raises StorageOperationError."""
        env = institutions_and_users
        school = env["school_a"]

        file_stream = io.BytesIO(VALID_PDF_BYTES)
        file_stream.name = "test.pdf"

        with patch.object(
            LocalStorageAdapter, "save_file", side_effect=OSError("Disk write failed")
        ):
            with pytest.raises(StorageOperationError) as exc:
                FileStorageService.store_file(
                    file_obj=file_stream,
                    institution=school,
                    category=FileCategory.GENERAL,
                )
            assert "Failed to store file" in str(exc.value)

    def test_get_presigned_download_url(self, institutions_and_users, tmp_path):
        """get_presigned_download_url produces time-limited signed URL and logs audit entry."""
        env = institutions_and_users
        school = env["school_a"]
        user = env["head_teacher"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            file_stream = io.BytesIO(VALID_PDF_BYTES)
            file_stream.name = "notes.pdf"
            stored = FileStorageService.store_file(
                file_obj=file_stream,
                institution=school,
                category=FileCategory.CLASS_NOTE,
                actor_user=user,
            )

            download_info = FileStorageService.get_presigned_download_url(
                stored_file=stored,
                actor_user=user,
                expires_in=900,
            )

            assert "download_url" in download_info
            assert "sig=" in download_info["download_url"]
            assert download_info["expires_in"] == 900
            assert download_info["file_id"] == str(stored.id)

            # Audit event logged
            assert AuditEvent.all_objects.filter(
                institution_id=school.id,
                action_code="file.download_url_generated",
                entity_id=str(stored.id),
            ).exists()

    def test_soft_delete_file(self, institutions_and_users, tmp_path):
        """soft_delete_file marks is_deleted and records audit event."""
        env = institutions_and_users
        school = env["school_a"]
        user = env["head_teacher"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            file_stream = io.BytesIO(VALID_PDF_BYTES)
            file_stream.name = "to_delete.pdf"
            stored = FileStorageService.store_file(
                file_obj=file_stream,
                institution=school,
                category=FileCategory.GENERAL,
                actor_user=user,
            )

            FileStorageService.soft_delete_file(stored_file=stored, actor_user=user)

            stored.refresh_from_db()
            assert stored.is_deleted
            assert stored.deleted_at is not None
            assert stored.deleted_by == user

            assert AuditEvent.all_objects.filter(
                institution_id=school.id,
                action_code="file.deleted",
                entity_id=str(stored.id),
            ).exists()


# =============================================================================
# 4. REST API Integration & Permission Tests
# =============================================================================


@pytest.mark.django_db
class TestFileStorageAPI:
    def setup_method(self):
        self.client = APIClient()

    def test_unauthenticated_request_rejected(self, institutions_and_users):
        """Unauthenticated requests are rejected with 401."""
        school = institutions_and_users["school_a"]
        res = self.client.get(f"/api/v1/institutions/{school.id}/files/")
        assert res.status_code == status.HTTP_401_UNAUTHORIZED

    def test_cross_tenant_access_denied(self, institutions_and_users):
        """User belonging only to School A cannot access School B's file endpoints."""
        school_b = institutions_and_users["school_b"]
        teacher_a = institutions_and_users["teacher"]

        self.client.force_authenticate(user=teacher_a)
        res = self.client.get(f"/api/v1/institutions/{school_b.id}/files/")
        assert res.status_code == status.HTTP_403_FORBIDDEN

    def test_upload_restricted_student_document_permissions(self, institutions_and_users, tmp_path):
        """Authorized Staff and Head Teacher may upload restricted documents; Teachers & Students cannot."""
        env = institutions_and_users
        school = env["school_a"]

        url = f"/api/v1/institutions/{school.id}/files/upload/"

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            # 1. Authorized Staff -> 201 Created
            self.client.force_authenticate(user=env["staff"])
            upload_data = {
                "file": SimpleUploadedFile(
                    "cert.pdf", VALID_PDF_BYTES, content_type="application/pdf"
                ),
                "file_category": FileCategory.RESTRICTED_DOCUMENT,
                "description": "Student Birth Cert",
            }
            res = self.client.post(url, upload_data, format="multipart")
            assert res.status_code == status.HTTP_201_CREATED
            assert "storage_key" not in res.data  # Security invariant: internal key never leaked
            assert res.data["original_filename"] == "cert.pdf"

            # 2. Head Teacher -> 201 Created
            self.client.force_authenticate(user=env["head_teacher"])
            upload_data = {
                "file": SimpleUploadedFile(
                    "cert2.pdf", VALID_PDF_BYTES, content_type="application/pdf"
                ),
                "file_category": FileCategory.RESTRICTED_DOCUMENT,
            }
            res = self.client.post(url, upload_data, format="multipart")
            assert res.status_code == status.HTTP_201_CREATED

            # 3. Teacher -> 403 Forbidden
            self.client.force_authenticate(user=env["teacher"])
            upload_data = {
                "file": SimpleUploadedFile(
                    "cert3.pdf", VALID_PDF_BYTES, content_type="application/pdf"
                ),
                "file_category": FileCategory.RESTRICTED_DOCUMENT,
            }
            res = self.client.post(url, upload_data, format="multipart")
            assert res.status_code == status.HTTP_403_FORBIDDEN

            # 4. Student -> 403 Forbidden
            self.client.force_authenticate(user=env["student"])
            upload_data = {
                "file": SimpleUploadedFile(
                    "cert4.pdf", VALID_PDF_BYTES, content_type="application/pdf"
                ),
                "file_category": FileCategory.RESTRICTED_DOCUMENT,
            }
            res = self.client.post(url, upload_data, format="multipart")
            assert res.status_code == status.HTTP_403_FORBIDDEN

    def test_upload_class_note_permissions(self, institutions_and_users, tmp_path):
        """Teachers and Head Teachers can upload class notes; Students cannot."""
        env = institutions_and_users
        school = env["school_a"]
        url = f"/api/v1/institutions/{school.id}/files/upload/"

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            # 1. Teacher -> 201 Created
            self.client.force_authenticate(user=env["teacher"])
            res = self.client.post(
                url,
                {
                    "file": SimpleUploadedFile(
                        "math_ch1.pdf", VALID_PDF_BYTES, content_type="application/pdf"
                    ),
                    "file_category": FileCategory.CLASS_NOTE,
                },
                format="multipart",
            )
            assert res.status_code == status.HTTP_201_CREATED

            # 2. Student -> 403 Forbidden
            self.client.force_authenticate(user=env["student"])
            res = self.client.post(
                url,
                {
                    "file": SimpleUploadedFile(
                        "fake.pdf", VALID_PDF_BYTES, content_type="application/pdf"
                    ),
                    "file_category": FileCategory.CLASS_NOTE,
                },
                format="multipart",
            )
            assert res.status_code == status.HTTP_403_FORBIDDEN

    def test_delete_restricted_document_permissions(self, institutions_and_users, tmp_path):
        """Only Head Teacher may delete restricted student documents (D04 Section 6.4). Staff & Teacher denied."""
        env = institutions_and_users
        school = env["school_a"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            file_stream = io.BytesIO(VALID_PDF_BYTES)
            file_stream.name = "doc.pdf"
            stored = FileStorageService.store_file(
                file_obj=file_stream,
                institution=school,
                category=FileCategory.RESTRICTED_DOCUMENT,
                actor_user=env["head_teacher"],
            )

            detail_url = f"/api/v1/institutions/{school.id}/files/{stored.id}/"

            # 1. Authorized Staff attempts delete -> 403 Forbidden (PERM-T012)
            self.client.force_authenticate(user=env["staff"])
            res = self.client.delete(detail_url)
            assert res.status_code == status.HTTP_403_FORBIDDEN

            # 2. Teacher attempts delete -> 403 Forbidden (PERM-T013)
            self.client.force_authenticate(user=env["teacher"])
            res = self.client.delete(detail_url)
            assert res.status_code == status.HTTP_403_FORBIDDEN

            # 3. Head Teacher deletes -> 204 No Content (PERM-T014)
            self.client.force_authenticate(user=env["head_teacher"])
            res = self.client.delete(detail_url)
            assert res.status_code == status.HTTP_204_NO_CONTENT

            stored.refresh_from_db()
            assert stored.is_deleted

    def test_delete_class_note_permissions(self, institutions_and_users, tmp_path):
        """Uploader teacher and Head Teacher can delete note; other teachers cannot."""
        env = institutions_and_users
        school = env["school_a"]

        # Create another teacher in School A
        other_teacher = User.objects.create_user(
            phone_number="01711000999", pin="5829", name="Other"
        )
        InstitutionMembership.objects.create(
            institution=school, user=other_teacher, role=UserRole.TEACHER
        )

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            file_stream = io.BytesIO(VALID_PDF_BYTES)
            file_stream.name = "note.pdf"
            stored = FileStorageService.store_file(
                file_obj=file_stream,
                institution=school,
                category=FileCategory.CLASS_NOTE,
                actor_user=env["teacher"],
            )

            detail_url = f"/api/v1/institutions/{school.id}/files/{stored.id}/"

            # Other teacher attempts delete -> 403
            self.client.force_authenticate(user=other_teacher)
            res = self.client.delete(detail_url)
            assert res.status_code == status.HTTP_403_FORBIDDEN

            # Uploader teacher deletes -> 204
            self.client.force_authenticate(user=env["teacher"])
            res = self.client.delete(detail_url)
            assert res.status_code == status.HTTP_204_NO_CONTENT

    def test_file_download_presigned_url_flow(self, institutions_and_users, tmp_path):
        """Download endpoint returns valid expiring URL that can be retrieved via private media view."""
        env = institutions_and_users
        school = env["school_a"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            file_stream = io.BytesIO(VALID_PDF_BYTES)
            file_stream.name = "lecture.pdf"
            stored = FileStorageService.store_file(
                file_obj=file_stream,
                institution=school,
                category=FileCategory.CLASS_NOTE,
                actor_user=env["teacher"],
            )

            download_url = f"/api/v1/institutions/{school.id}/files/{stored.id}/download/"

            # Student accesses download URL
            self.client.force_authenticate(user=env["student"])
            res = self.client.get(download_url)
            assert res.status_code == status.HTTP_200_OK
            assert "download_url" in res.data
            assert res.data["expires_in"] == 900
            assert res.data["original_filename"] == "lecture.pdf"

            # Execute download against returned URL
            direct_url = res.data["download_url"]
            # Extract relative path and query
            rel_path = direct_url.split("/api/v1/media/private/")[-1]
            file_path, query = rel_path.split("?")

            download_client = APIClient()
            dl_res = download_client.get(f"/api/v1/media/private/{file_path}?{query}")
            assert dl_res.status_code == status.HTTP_200_OK
            assert dl_res.getvalue() == VALID_PDF_BYTES

    def test_restricted_document_view_denied_for_students(self, institutions_and_users, tmp_path):
        """Students cannot view or download restricted student documents."""
        env = institutions_and_users
        school = env["school_a"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            file_stream = io.BytesIO(VALID_PDF_BYTES)
            file_stream.name = "restricted.pdf"
            stored = FileStorageService.store_file(
                file_obj=file_stream,
                institution=school,
                category=FileCategory.RESTRICTED_DOCUMENT,
                actor_user=env["head_teacher"],
            )

            detail_url = f"/api/v1/institutions/{school.id}/files/{stored.id}/"
            download_url = f"/api/v1/institutions/{school.id}/files/{stored.id}/download/"

            self.client.force_authenticate(user=env["student"])

            # Metadata request -> 403
            res = self.client.get(detail_url)
            assert res.status_code == status.HTTP_403_FORBIDDEN

            # Download request -> 403
            res = self.client.get(download_url)
            assert res.status_code == status.HTTP_403_FORBIDDEN

    def test_listing_filters_restricted_documents_for_students(
        self, institutions_and_users, tmp_path
    ):
        """Student listing automatically excludes restricted student documents."""
        env = institutions_and_users
        school = env["school_a"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            # Create a restricted doc and a class note
            f1 = io.BytesIO(VALID_PDF_BYTES)
            f1.name = "cert.pdf"
            FileStorageService.store_file(
                file_obj=f1,
                institution=school,
                category=FileCategory.RESTRICTED_DOCUMENT,
                actor_user=env["head_teacher"],
            )

            f2 = io.BytesIO(VALID_PDF_BYTES)
            f2.name = "note.pdf"
            FileStorageService.store_file(
                file_obj=f2,
                institution=school,
                category=FileCategory.CLASS_NOTE,
                actor_user=env["teacher"],
            )

            list_url = f"/api/v1/institutions/{school.id}/files/"

            # Student listing: sees only the note
            self.client.force_authenticate(user=env["student"])
            res = self.client.get(list_url)
            assert res.status_code == status.HTTP_200_OK
            filenames = [item["original_filename"] for item in res.data]
            assert "note.pdf" in filenames
            assert "cert.pdf" not in filenames

            # Student explicitly requesting category=restricted_document -> 403
            res = self.client.get(f"{list_url}?category={FileCategory.RESTRICTED_DOCUMENT}")
            assert res.status_code == status.HTTP_403_FORBIDDEN


# =============================================================================
# 5. Background Cleanup Task Tests
# =============================================================================


@pytest.mark.django_db
class TestStorageCleanupTask:
    def test_cleanup_soft_deleted_files_task(self, institutions_and_users, tmp_path):
        """Task purges files soft-deleted > 30 days ago, while keeping recent or active files."""
        env = institutions_and_users
        school = env["school_a"]
        user = env["head_teacher"]

        with override_settings(PRIVATE_MEDIA_ROOT=tmp_path):
            # 1. Active file (should NOT be deleted)
            f1 = io.BytesIO(VALID_PDF_BYTES)
            f1.name = "active.pdf"
            active_file = FileStorageService.store_file(
                file_obj=f1,
                institution=school,
                category=FileCategory.GENERAL,
                actor_user=user,
            )

            # 2. Recently soft-deleted file (5 days ago - should NOT be deleted)
            f2 = io.BytesIO(VALID_PDF_BYTES)
            f2.name = "recent_del.pdf"
            recent_del = FileStorageService.store_file(
                file_obj=f2,
                institution=school,
                category=FileCategory.GENERAL,
                actor_user=user,
            )
            recent_del.is_deleted = True
            recent_del.deleted_at = timezone.now() - timedelta(days=5)
            recent_del.save()

            # 3. Old soft-deleted file (35 days ago - SHOULD be purged)
            f3 = io.BytesIO(VALID_PDF_BYTES)
            f3.name = "old_del.pdf"
            old_del = FileStorageService.store_file(
                file_obj=f3,
                institution=school,
                category=FileCategory.GENERAL,
                actor_user=user,
            )
            old_del.is_deleted = True
            old_del.deleted_at = timezone.now() - timedelta(days=35)
            old_del.save()

            # Confirm file existed physically before task
            adapter = get_storage_service()
            assert adapter.file_exists(old_del.storage_key)

            # Run task
            result = cleanup_soft_deleted_files_task.apply(
                args=[],
                kwargs={"institution_id": school.id, "retention_days": 30},
                throw=True,
            ).get()

            assert result["purged"] == 1
            assert result["failed"] == 0

            # Verify old_del is deleted from DB and physical disk
            assert not StoredFile.all_objects.filter(id=old_del.id).exists()
            assert not adapter.file_exists(old_del.storage_key)
            assert AuditEvent.all_objects.filter(
                action_code="file.physically_purged", entity_id=str(old_del.id)
            ).exists()

            # Verify active and recent_del are still present
            assert StoredFile.all_objects.filter(id=active_file.id).exists()
            assert StoredFile.all_objects.filter(id=recent_del.id).exists()
            assert adapter.file_exists(active_file.storage_key)
            assert adapter.file_exists(recent_del.storage_key)
