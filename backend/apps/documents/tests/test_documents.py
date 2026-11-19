"""API, permission, tenant and audit tests for student documents (OCE-48)."""

from __future__ import annotations

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.documents.models import StudentDocument
from apps.documents.tests.conftest import auth_client
from apps.students.models import StudentProfile

VALID_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"


@pytest.fixture
def media_root(tmp_path, settings):
    settings.PRIVATE_MEDIA_ROOT = tmp_path
    return tmp_path


def _pdf(name="document.pdf"):
    return SimpleUploadedFile(name, VALID_PDF_BYTES, content_type="application/pdf")


def _payload(student, document_type="BIRTH_CERTIFICATE", description="Birth certificate"):
    return {
        "student_id": str(student.id),
        "document_type": document_type,
        "description": description,
        "file": _pdf(),
    }


@pytest.mark.django_db
class TestDocumentUpload:
    def test_head_teacher_uploads_document(self, head_client, student_profile, media_root):
        response = head_client.post(
            "/api/v1/documents/", data=_payload(student_profile), format="multipart"
        )
        assert response.status_code == status.HTTP_201_CREATED
        body = response.json()
        assert body["student"]["student_id"] == "ST-2026-1001"
        assert body["document_type"] == "BIRTH_CERTIFICATE"
        assert body["file"]["original_filename"] == "document.pdf"
        assert "storage_key" not in body["file"]
        assert AuditEvent.all_objects.filter(action_code="student_document.create").exists()

    def test_authorized_staff_can_upload(self, staff_client, student_profile, media_root):
        response = staff_client.post(
            "/api/v1/documents/", data=_payload(student_profile), format="multipart"
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_teacher_and_student_cannot_upload(
        self, teacher_client, student_client, student_profile, media_root
    ):
        for client in (teacher_client, student_client):
            response = client.post(
                "/api/v1/documents/", data=_payload(student_profile), format="multipart"
            )
            assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_coaching_center_is_denied(self, coaching_client, media_root):
        response = coaching_client.get("/api/v1/documents/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_student_from_other_institution_is_rejected(
        self, head_client, other_student, media_root
    ):
        response = head_client.post(
            "/api/v1/documents/", data=_payload(other_student), format="multipart"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "student_id" in response.json()

    def test_archived_student_is_rejected(self, head_client, student_profile, media_root):
        student_profile.is_archived = True
        student_profile.save(update_fields=["is_archived"])
        response = head_client.post(
            "/api/v1/documents/", data=_payload(student_profile), format="multipart"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_invalid_document_type_is_rejected(self, head_client, student_profile, media_root):
        response = head_client.post(
            "/api/v1/documents/",
            data=_payload(student_profile, document_type="NOT_A_TYPE"),
            format="multipart",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_unsupported_file_is_rejected(self, head_client, student_profile, media_root):
        payload = _payload(student_profile)
        payload["file"] = SimpleUploadedFile(
            "malware.exe", b"MZ\x90\x00\x03\x00", content_type="application/octet-stream"
        )
        response = head_client.post("/api/v1/documents/", data=payload, format="multipart")
        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestDocumentReadAndDownload:
    def _create(self, client, student):
        return client.post("/api/v1/documents/", data=_payload(student), format="multipart").json()

    def test_staff_can_list_and_download(
        self, head_client, staff_client, authorized_staff, student_profile, media_root
    ):
        created = self._create(head_client, student_profile)

        listed = staff_client.get("/api/v1/documents/")
        assert listed.status_code == status.HTTP_200_OK
        assert listed.json()["count"] == 1

        detail = staff_client.get(f"/api/v1/documents/{created['id']}/")
        assert detail.status_code == status.HTTP_200_OK

        download = staff_client.get(f"/api/v1/documents/{created['id']}/download/")
        assert download.status_code == status.HTTP_200_OK
        assert download.json()["download_url"]

        viewed = AuditEvent.all_objects.filter(
            action_code="student_document.viewed", entity_id=created["id"]
        )
        assert viewed.filter(metadata__access="metadata").exists()
        assert viewed.filter(metadata__access="download").exists()
        assert viewed.first().actor_user_id == authorized_staff.id
        assert viewed.first().institution_id == student_profile.institution_id

    def test_teacher_cannot_list(self, teacher_client):
        assert teacher_client.get("/api/v1/documents/").status_code == status.HTTP_403_FORBIDDEN

    def test_other_institution_cannot_read(
        self, head_client, other_client, student_profile, media_root
    ):
        created = self._create(head_client, student_profile)
        assert (
            other_client.get(f"/api/v1/documents/{created['id']}/").status_code
            == status.HTTP_404_NOT_FOUND
        )

    def test_search_and_student_filter(self, head_client, student_profile, media_root):
        self._create(head_client, student_profile)
        assert head_client.get("/api/v1/documents/?search=Rahim").json()["count"] == 1
        assert (
            head_client.get(f"/api/v1/documents/?student_id={student_profile.id}").json()["count"]
            == 1
        )
        assert head_client.get("/api/v1/documents/?search=NoSuchStudent").json()["count"] == 0


@pytest.mark.django_db
class TestDocumentUpdateAndDelete:
    def _create(self, client, student):
        return client.post("/api/v1/documents/", data=_payload(student), format="multipart").json()

    def test_uploader_can_update_metadata(
        self, staff_client, head_client, student_profile, media_root
    ):
        created = self._create(staff_client, student_profile)
        response = staff_client.patch(
            f"/api/v1/documents/{created['id']}/",
            data={"description": "Verified by office", "document_type": "OTHER"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["description"] == "Verified by office"
        assert AuditEvent.all_objects.filter(action_code="student_document.update").exists()

    def test_staff_cannot_delete(self, staff_client, head_client, student_profile, media_root):
        created = self._create(head_client, student_profile)
        response = staff_client.delete(f"/api/v1/documents/{created['id']}/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_head_teacher_soft_deletes_document_and_file(
        self, head_client, student_profile, media_root
    ):
        created = self._create(head_client, student_profile)
        document = StudentDocument.all_objects.get(id=created["id"])
        stored_file = document.file

        response = head_client.delete(f"/api/v1/documents/{created['id']}/")
        assert response.status_code == status.HTTP_204_NO_CONTENT

        document.refresh_from_db()
        stored_file.refresh_from_db()
        assert document.is_deleted is True
        assert document.deleted_at is not None
        assert stored_file.is_deleted is True
        assert head_client.get("/api/v1/documents/").json()["count"] == 0
        assert AuditEvent.all_objects.filter(action_code="student_document.delete").exists()


@pytest.mark.django_db
class TestDocumentTenantIsolation:
    def test_student_profile_listing_isolated(
        self, head_client, other_client, student_profile, other_student, media_root
    ):
        head_client.post("/api/v1/documents/", data=_payload(student_profile), format="multipart")
        other_client.post("/api/v1/documents/", data=_payload(other_student), format="multipart")
        assert head_client.get("/api/v1/documents/").json()["count"] == 1
        assert other_client.get("/api/v1/documents/").json()["count"] == 1

    def test_foreign_student_uuid_is_rejected(
        self, api_client, head_teacher, institution_school, other_student, media_root
    ):
        client = auth_client(api_client, head_teacher, institution_school)
        response = client.post(
            "/api/v1/documents/", data=_payload(other_student), format="multipart"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert not StudentProfile.all_objects.filter(
            id=other_student.id, institution=institution_school
        ).exists()
