"""Model, API, permission and tenant tests for class notes (OCE-47)."""

from __future__ import annotations

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.notes.models import Note
from apps.notes.tests.conftest import auth_client

VALID_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"


def _create_api_payload(class_obj, subject, title="Algebra Notes", **extra):
    payload = {
        "title": title,
        "class_id": str(class_obj.id),
        "subject_id": str(subject.id),
        "content_type": "TEXT",
        "text_content": "Chapter 1 summary",
    }
    payload.update(extra)
    return payload


@pytest.fixture
def media_root(tmp_path, settings):
    settings.PRIVATE_MEDIA_ROOT = tmp_path
    return tmp_path


@pytest.mark.django_db
class TestNoteCreatePermissions:
    def test_teacher_can_create_text_note(
        self, teacher_client, class_ten, subject_math, teacher_membership
    ):
        response = teacher_client.post(
            "/api/v1/notes/",
            data=_create_api_payload(class_ten, subject_math),
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        body = response.json()
        assert body["title"] == "Algebra Notes"
        assert body["class_name"] == "Class 10"
        assert body["subject_name"] == "Mathematics"
        assert body["can_edit"] is True
        assert AuditEvent.all_objects.filter(action_code="note.create").exists()

    def test_head_teacher_can_create_note(self, head_client, class_ten, subject_math):
        response = head_client.post(
            "/api/v1/notes/",
            data=_create_api_payload(class_ten, subject_math, title="Head Note"),
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_student_cannot_create_note(self, student_client, class_ten, subject_math):
        response = student_client.post(
            "/api/v1/notes/",
            data=_create_api_payload(class_ten, subject_math),
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_authorized_staff_cannot_create_note(
        self, api_client, authorized_staff, institution_school, class_ten, subject_math
    ):
        client = auth_client(api_client, authorized_staff, institution_school)
        response = client.post(
            "/api/v1/notes/",
            data=_create_api_payload(class_ten, subject_math),
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_cross_tenant_class_is_rejected(self, teacher_client, other_class, subject_math):
        response = teacher_client.post(
            "/api/v1/notes/",
            data=_create_api_payload(other_class, subject_math),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "class_id" in response.json()

    def test_text_note_requires_content(self, teacher_client, class_ten, subject_math):
        payload = _create_api_payload(class_ten, subject_math)
        payload["text_content"] = ""
        response = teacher_client.post("/api/v1/notes/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestNoteVisibility:
    def _create(self, client, class_obj, subject, title):
        return client.post(
            "/api/v1/notes/",
            data=_create_api_payload(class_obj, subject, title=title),
            format="json",
        )

    def test_student_sees_only_enrolled_class_notes(
        self,
        teacher_client,
        student_client,
        class_ten,
        class_nine,
        subject_math,
        student_enrollment,
    ):
        self._create(teacher_client, class_ten, subject_math, "Class 10 Note")
        self._create(teacher_client, class_nine, subject_math, "Class 9 Note")

        response = student_client.get("/api/v1/notes/")
        assert response.status_code == status.HTTP_200_OK
        titles = [row["title"] for row in response.json()["results"]]
        assert titles == ["Class 10 Note"]

    def test_student_cannot_open_another_class_note(
        self,
        teacher_client,
        student_client,
        class_nine,
        subject_math,
        student_enrollment,
    ):
        created = self._create(teacher_client, class_nine, subject_math, "Class 9 Note")
        note_id = created.json()["id"]

        response = student_client.get(f"/api/v1/notes/{note_id}/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_sees_all_institution_notes(
        self,
        teacher_client,
        other_teacher,
        class_ten,
        class_nine,
        subject_math,
    ):
        self._create(teacher_client, class_ten, subject_math, "A")
        self._create(teacher_client, class_nine, subject_math, "B")

        second_client = auth_client(teacher_client, other_teacher, class_ten.institution)
        response = second_client.get("/api/v1/notes/")
        assert response.json()["count"] == 2

    def test_other_institution_cannot_read_note(
        self,
        teacher_client,
        other_school_teacher,
        institution_other,
        class_ten,
        subject_math,
    ):
        created = self._create(teacher_client, class_ten, subject_math, "Private")
        note_id = created.json()["id"]

        client = auth_client(teacher_client, other_school_teacher, institution_other)
        assert client.get(f"/api/v1/notes/{note_id}/").status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
class TestNoteEditAndArchive:
    def _create(self, client, class_obj, subject):
        return client.post(
            "/api/v1/notes/",
            data=_create_api_payload(class_obj, subject),
            format="json",
        )

    def test_creator_can_edit(self, teacher_client, class_ten, subject_math):
        note_id = self._create(teacher_client, class_ten, subject_math).json()["id"]
        response = teacher_client.patch(
            f"/api/v1/notes/{note_id}/",
            data={"title": "Updated Title", "description": "Revised"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["title"] == "Updated Title"
        assert AuditEvent.all_objects.filter(action_code="note.update").exists()

    def test_non_creator_cannot_edit(
        self,
        teacher_client,
        other_teacher,
        class_ten,
        subject_math,
    ):
        note_id = self._create(teacher_client, class_ten, subject_math).json()["id"]
        client = auth_client(teacher_client, other_teacher, class_ten.institution)
        response = client.patch(
            f"/api/v1/notes/{note_id}/", data={"title": "Hijacked"}, format="json"
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_head_teacher_can_delete_any_note(
        self, teacher_client, head_client, class_ten, subject_math
    ):
        note_id = self._create(teacher_client, class_ten, subject_math).json()["id"]
        response = head_client.delete(f"/api/v1/notes/{note_id}/")
        assert response.status_code == status.HTTP_204_NO_CONTENT
        assert not Note.all_objects.filter(id=note_id, visibility_status="PUBLISHED").exists()
        assert AuditEvent.all_objects.filter(action_code="note.archive").exists()

    def test_student_cannot_delete(self, teacher_client, student_client, class_ten, subject_math):
        note_id = self._create(teacher_client, class_ten, subject_math).json()["id"]
        response = student_client.delete(f"/api/v1/notes/{note_id}/")
        assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestNoteFileAndDownload:
    def test_pdf_note_upload_and_download(
        self, teacher_client, class_ten, subject_math, media_root
    ):
        upload = SimpleUploadedFile("chapter.pdf", VALID_PDF_BYTES, content_type="application/pdf")
        response = teacher_client.post(
            "/api/v1/notes/",
            data={
                "title": "PDF Handout",
                "class_id": str(class_ten.id),
                "subject_id": str(subject_math.id),
                "content_type": "PDF",
                "file": upload,
            },
            format="multipart",
        )
        assert response.status_code == status.HTTP_201_CREATED
        body = response.json()
        note_id = body["id"]
        assert body["file"]["original_filename"] == "chapter.pdf"
        assert "storage_key" not in body["file"]

        download = teacher_client.get(f"/api/v1/notes/{note_id}/download/")
        assert download.status_code == status.HTTP_200_OK
        assert download.json()["download_url"]

    def test_text_note_download_is_rejected(self, teacher_client, class_ten, subject_math):
        note_id = teacher_client.post(
            "/api/v1/notes/",
            data=_create_api_payload(class_ten, subject_math),
            format="json",
        ).json()["id"]
        response = teacher_client.get(f"/api/v1/notes/{note_id}/download/")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_archiving_preserves_private_file(
        self, teacher_client, class_ten, subject_math, media_root
    ):
        upload = SimpleUploadedFile("chapter.pdf", VALID_PDF_BYTES, content_type="application/pdf")
        note_id = teacher_client.post(
            "/api/v1/notes/",
            data={
                "title": "PDF Handout",
                "class_id": str(class_ten.id),
                "subject_id": str(subject_math.id),
                "content_type": "PDF",
                "file": upload,
            },
            format="multipart",
        ).json()["id"]

        stored_file = Note.all_objects.get(id=note_id).file
        assert teacher_client.delete(f"/api/v1/notes/{note_id}/").status_code == 204

        stored_file.refresh_from_db()
        assert stored_file.is_deleted is False
        assert Note.all_objects.get(id=note_id).visibility_status == "ARCHIVED"

    def test_unsupported_file_is_rejected(
        self, teacher_client, class_ten, subject_math, media_root
    ):
        upload = SimpleUploadedFile(
            "malware.exe", b"MZ\x90\x00\x03\x00", content_type="application/octet-stream"
        )
        response = teacher_client.post(
            "/api/v1/notes/",
            data={
                "title": "Bad",
                "class_id": str(class_ten.id),
                "subject_id": str(subject_math.id),
                "content_type": "PDF",
                "file": upload,
            },
            format="multipart",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestNoteListFilters:
    def test_search_and_subject_filter(self, teacher_client, class_ten, subject_math):
        for title in ("Algebra Basics", "Geometry Basics", "Poetry"):
            teacher_client.post(
                "/api/v1/notes/",
                data=_create_api_payload(class_ten, subject_math, title=title),
                format="json",
            )

        response = teacher_client.get("/api/v1/notes/?search=Basics")
        assert response.json()["count"] == 2

        response = teacher_client.get(f"/api/v1/notes/?subject_id={subject_math.id}")
        assert response.json()["count"] == 3

        page = teacher_client.get("/api/v1/notes/?limit=2&offset=0")
        assert len(page.json()["results"]) == 2
        assert page.json()["count"] == 3
