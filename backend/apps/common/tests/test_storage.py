"""Tests for storage abstraction, LocalStorageAdapter, S3StorageAdapter, and signed URLs."""

import io
import shutil
import tempfile
import time
from pathlib import Path
from unittest import mock

from django.core.exceptions import ImproperlyConfigured
from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.common.storage.factory import get_storage_service
from apps.common.storage.local import LocalStorageAdapter
from apps.common.storage.s3 import S3StorageAdapter
from apps.common.storage.views import private_file_download_view


class StorageServiceTests(SimpleTestCase):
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

        # 1. Valid signature
        self.assertTrue(self.adapter.verify_signature(file_path, expires_at, signature))

        # 2. Tampered file path
        self.assertFalse(self.adapter.verify_signature("notes/other.pdf", expires_at, signature))

        # 3. Expired timestamp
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


class PrivateFileDownloadViewTests(SimpleTestCase):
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
