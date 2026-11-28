"""Plan-based storage quota tests (D79 / OCE-149)."""

from __future__ import annotations

import io
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.storage.models import FileCategory, StoredFile
from apps.common.storage.quota import (
    get_storage_usage,
    storage_snapshot,
)
from apps.common.storage.services import FileStorageService
from apps.institutions.models import Institution, InstitutionType
from apps.subscriptions.constants import DEFAULT_STORAGE_LIMIT_BYTES, STORAGE_LIMIT_BY_PLAN
from apps.subscriptions.exceptions import StorageQuotaExceeded
from apps.subscriptions.models import Plan
from apps.subscriptions.services import SubscriptionService
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole, UserStatus
from apps.users.services import add_institution_membership
from apps.users.tokens import create_access_token

VALID_PDF = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"


@pytest.fixture
def school(db):
    return Institution.objects.create(
        name="Storage High School", code="storage-quota", institution_type=InstitutionType.SCHOOL
    )


@pytest.fixture
def other_school(db):
    return Institution.objects.create(
        name="Other High School", code="storage-other", institution_type=InstitutionType.SCHOOL
    )


@pytest.fixture
def head(school):
    user = User.objects.create_user(
        phone_number="+8801888000001", pin="246810", name="Storage Head", status=UserStatus.ACTIVE
    )
    add_institution_membership(
        user=user,
        institution=school,
        role=UserRole.HEAD_TEACHER,
        status=MembershipStatus.ACTIVE,
        is_primary=True,
    )
    return user


@pytest.fixture
def head_client(head, school):
    client = APIClient()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {create_access_token(head)}",
        HTTP_X_INSTITUTION_ID=str(school.id),
    )
    return client


@pytest.fixture
def plan(db):
    return Plan.objects.create(
        code="TESTPLAN",
        name="Test Plan",
        institution_type="SCHOOL",
        price_amount=Decimal("100.00"),
        student_limit=100,
        storage_limit_bytes=1024,
    )


def _stored_file(institution, size, name="existing.pdf"):
    return StoredFile.all_objects.create(
        institution=institution,
        storage_key=f"{institution.id}/{name}",
        original_filename=name,
        file_category=FileCategory.GENERAL,
        detected_mime_type="application/pdf",
        size_bytes=size,
    )


@pytest.mark.django_db
class TestStorageAllowances:
    def test_approved_plan_mapping(self):
        assert STORAGE_LIMIT_BY_PLAN["BASIC"] == 1024 * 1024 * 1024
        assert STORAGE_LIMIT_BY_PLAN["STANDARD"] == 5 * 1024 * 1024 * 1024
        assert STORAGE_LIMIT_BY_PLAN["PREMIUM"] == 10 * 1024 * 1024 * 1024
        assert STORAGE_LIMIT_BY_PLAN["COACHING_CENTER"] == 1024 * 1024 * 1024

    def test_no_plan_gets_100mb_free_allowance(self, school):
        snapshot = storage_snapshot(school)
        assert snapshot["plan"] is None
        assert snapshot["limit_bytes"] == DEFAULT_STORAGE_LIMIT_BYTES
        assert snapshot["used_bytes"] == 0
        assert snapshot["remaining_bytes"] == DEFAULT_STORAGE_LIMIT_BYTES
        assert snapshot["unlimited"] is False

    def test_assigned_plan_sets_limit_and_remaining(self, school, plan):
        SubscriptionService.assign_plan(institution=school, plan=plan)
        _stored_file(school, 24, "a.pdf")
        snapshot = storage_snapshot(school)
        assert snapshot["plan"] == "TESTPLAN"
        assert snapshot["limit_bytes"] == 1024
        assert snapshot["used_bytes"] == 24
        assert snapshot["remaining_bytes"] == 1000

    def test_usage_ignores_deleted_and_other_tenants(self, school, other_school):
        active = _stored_file(school, 100, "active.pdf")
        _stored_file(school, 900, "deleted.pdf").soft_delete()
        _stored_file(other_school, 5000, "other.pdf")

        assert get_storage_usage(school) == active.size_bytes
        assert get_storage_usage(other_school) == 5000


@pytest.mark.django_db
class TestStorageQuotaEnforcement:
    def _upload(self, school, head, payload=VALID_PDF):
        membership = InstitutionMembership.all_objects.get(user=head, institution=school)
        return FileStorageService.store_file(
            file_obj=io.BytesIO(payload),
            institution=school,
            category=FileCategory.GENERAL,
            actor_user=head,
            actor_membership=membership,
            original_filename="note.pdf",
        )

    def test_upload_rejected_before_adapter_write(self, school, head, plan):
        SubscriptionService.assign_plan(institution=school, plan=plan)
        _stored_file(school, 1023, "fills.pdf")

        with patch("apps.common.storage.services.get_storage_service") as adapter_factory:
            with pytest.raises(StorageQuotaExceeded) as excinfo:
                self._upload(school, head)
        adapter_factory.assert_not_called()
        details = excinfo.value.detail["error"]["details"]
        assert details["limit_bytes"] == 1024
        assert details["used_bytes"] == 1023
        assert details["required_bytes"] == len(VALID_PDF)
        assert details["remaining_bytes"] == 1

    def test_upload_within_quota_succeeds_and_usage_increases(
        self, school, head, plan, tmp_path, settings
    ):
        settings.PRIVATE_MEDIA_ROOT = tmp_path
        SubscriptionService.assign_plan(institution=school, plan=plan)
        before = get_storage_usage(school)
        stored = self._upload(school, head)
        assert stored.size_bytes == len(VALID_PDF)
        assert get_storage_usage(school) == before + stored.size_bytes

    def test_delete_reduces_usage(self, school, head, plan, tmp_path, settings):
        settings.PRIVATE_MEDIA_ROOT = tmp_path
        SubscriptionService.assign_plan(institution=school, plan=plan)
        stored = self._upload(school, head)
        used = get_storage_usage(school)
        assert used > 0

        FileStorageService.soft_delete_file(stored_file=stored, actor_user=head)
        assert get_storage_usage(school) == 0

    def test_api_upload_over_limit_returns_409(self, school, head, head_client, plan):
        SubscriptionService.assign_plan(institution=school, plan=plan)
        _stored_file(school, 1023, "fills.pdf")
        upload = SimpleUploadedFile("note.pdf", VALID_PDF, content_type="application/pdf")

        response = head_client.post(
            f"/api/v1/institutions/{school.id}/files/upload/",
            data={"file": upload, "file_category": FileCategory.GENERAL},
            format="multipart",
        )
        assert response.status_code == status.HTTP_409_CONFLICT
        body = response.json()
        assert body["error"]["code"] == "STORAGE_QUOTA_EXCEEDED"
        assert body["error"]["details"]["limit_bytes"] == 1024
        assert StoredFile.all_objects.filter(institution=school).count() == 1

    def test_snapshot_api_exposes_storage(self, school, head_client, plan):
        SubscriptionService.assign_plan(institution=school, plan=plan)
        _stored_file(school, 300, "doc.pdf")

        response = head_client.get("/api/v1/subscriptions/entitlements/")
        assert response.status_code == status.HTTP_200_OK
        storage = response.json()["storage"]
        assert storage["used_bytes"] == 300
        assert storage["limit_bytes"] == 1024
        assert storage["remaining_bytes"] == 724
        assert storage["plan"] == "TESTPLAN"
