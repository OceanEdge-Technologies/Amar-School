"""Model, API, permission and isolation tests for the Subject catalogue (OCE-39 / D53, D54)."""

import pytest
from django.db import IntegrityError
from rest_framework import status

from apps.academic.models import Subject
from apps.academic.tests.conftest import auth_client
from apps.common.audit.models import AuditEvent
from apps.institutions.context import tenant_context


def _create_subject(institution, name, code=""):
    with tenant_context(institution.id):
        return Subject.objects.create(institution=institution, name=name, code=code)


@pytest.mark.django_db
class TestSubjectModel:
    @pytest.mark.django_db(transaction=True)
    def test_name_is_unique_case_insensitively(self, institution_school):
        _create_subject(institution_school, "Physics", "PHY")
        with tenant_context(institution_school.id), pytest.raises(IntegrityError):
            Subject.objects.create(institution=institution_school, name="physics", code="PHY2")

    @pytest.mark.django_db(transaction=True)
    def test_code_is_unique_when_non_blank(self, institution_school):
        _create_subject(institution_school, "Physics", "PHY")
        with tenant_context(institution_school.id), pytest.raises(IntegrityError):
            Subject.objects.create(institution=institution_school, name="Chemistry", code="PHY")

    def test_blank_codes_are_allowed_repeatedly(self, institution_school):
        first = _create_subject(institution_school, "Physics", "")
        second = _create_subject(institution_school, "Chemistry", "")
        assert first.code == "" and second.code == ""

    def test_same_name_allowed_across_institutions(self, institution_school, institution_other):
        first = _create_subject(institution_school, "Physics", "PHY")
        second = _create_subject(institution_other, "Physics", "PHY")
        assert first.institution_id != second.institution_id


@pytest.mark.django_db
class TestSubjectAPI:
    def test_head_teacher_creates_lists_and_searches(
        self, api_client, head_teacher, institution_school
    ):
        client = auth_client(api_client, head_teacher, institution_school)

        created = client.post(
            "/api/v1/subjects/", data={"name": "উচ্চতর গণিত", "code": "HMATH"}, format="json"
        )
        assert created.status_code == status.HTTP_201_CREATED

        client.post("/api/v1/subjects/", data={"name": "পদার্থবিজ্ঞান", "code": "PHY"}, format="json")

        listed = client.get("/api/v1/subjects/")
        assert listed.json()["count"] == 2

        searched = client.get("/api/v1/subjects/?search=গণিত")
        assert searched.json()["count"] == 1
        assert searched.json()["results"][0]["code"] == "HMATH"

    def test_duplicate_name_returns_409(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        client.post("/api/v1/subjects/", data={"name": "Physics", "code": "P1"}, format="json")
        response = client.post(
            "/api/v1/subjects/", data={"name": "physics", "code": "P2"}, format="json"
        )
        assert response.status_code == status.HTTP_409_CONFLICT

    def test_audit_events_are_emitted(self, api_client, head_teacher, institution_school):
        client = auth_client(api_client, head_teacher, institution_school)
        created = client.post(
            "/api/v1/subjects/", data={"name": "Chemistry", "code": "CHEM"}, format="json"
        )
        subject_id = created.json()["id"]

        client.patch(
            f"/api/v1/subjects/{subject_id}/", data={"name": "Organic Chemistry"}, format="json"
        )
        client.post(f"/api/v1/subjects/{subject_id}/deactivate/")

        assert (
            AuditEvent.all_objects.filter(
                institution=institution_school, action_code="subject.create"
            ).count()
            == 1
        )
        assert (
            AuditEvent.all_objects.filter(
                institution=institution_school, action_code="subject.update"
            ).count()
            == 1
        )
        assert (
            AuditEvent.all_objects.filter(
                institution=institution_school, action_code="subject.deactivate"
            ).count()
            == 1
        )

    def test_teacher_can_read_but_not_manage(self, api_client, teacher, institution_school):
        client = auth_client(api_client, teacher, institution_school)
        assert client.get("/api/v1/subjects/").status_code == status.HTTP_200_OK
        assert (
            client.post(
                "/api/v1/subjects/", data={"name": "Blocked Subject"}, format="json"
            ).status_code
            == status.HTTP_403_FORBIDDEN
        )

    def test_student_is_denied(self, api_client, student_1, institution_school):
        client = auth_client(api_client, student_1, institution_school)
        assert client.get("/api/v1/subjects/").status_code == status.HTTP_403_FORBIDDEN

    def test_authorized_staff_can_manage(self, api_client, authorized_staff, institution_school):
        client = auth_client(api_client, authorized_staff, institution_school)
        response = client.post(
            "/api/v1/subjects/", data={"name": "ICT", "code": "ICT"}, format="json"
        )
        assert response.status_code == status.HTTP_201_CREATED

    def test_subject_from_other_institution_is_not_visible_or_reachable(
        self, api_client, head_teacher, institution_school, institution_other
    ):
        foreign = _create_subject(institution_other, "Foreign Subject", "FOR")
        client = auth_client(api_client, head_teacher, institution_school)

        listed = client.get("/api/v1/subjects/")
        assert all(row["id"] != str(foreign.id) for row in listed.json()["results"])
        assert (
            client.get(f"/api/v1/subjects/{foreign.id}/").status_code == status.HTTP_404_NOT_FOUND
        )
