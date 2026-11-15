"""Automated tests for Central Audit Log Foundation (M3.7, OCE-69).

Derived from:
- D06 Database Design Section 13.3, 15, 16
- D08 Authentication and Security Section 9
- D04 Roles and Permissions Section 5 (AUDIT_VIEW)
- PRD TEN-005, TEN-006, AUTHZ-001, AUTHZ-002, AUTHZ-008
"""

from __future__ import annotations

import uuid
from datetime import timedelta

import pytest
from django.core.exceptions import PermissionDenied
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.api.logging import set_current_request_id
from apps.common.audit.models import AuditEvent, AuditSource
from apps.common.audit.services import (
    get_audit_trail,
    record_audit_event,
    sanitize_audit_payload,
)
from apps.institutions.context import clear_current_tenant, tenant_context
from apps.institutions.models import Institution, InstitutionType
from apps.users.events import (
    log_guardian_created,
    log_leave_override,
    log_membership_approved,
    log_otp_requested,
    log_pin_changed,
    log_restricted_document_deleted,
    log_user_registered,
)
from apps.users.models import (
    Guardian,
    InstitutionMembership,
    OTPChallenge,
    OTPPurpose,
    User,
    UserRole,
)


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def institutions_setup():
    clear_current_tenant()
    school_a = Institution.objects.create(
        name="Dhaka High School",
        code="dhs-audit",
        institution_type=InstitutionType.SCHOOL,
    )
    school_b = Institution.objects.create(
        name="Chittagong Academy",
        code="ctg-audit",
        institution_type=InstitutionType.SCHOOL,
    )
    coaching = Institution.objects.create(
        name="Apex Coaching",
        code="apex-audit",
        institution_type=InstitutionType.COACHING_CENTER,
    )
    return school_a, school_b, coaching


@pytest.fixture
def users_setup(institutions_setup):
    school_a, school_b, coaching = institutions_setup

    head_teacher = User.objects.create_user(
        phone_number="01711000001", pin="5829", name="Head Teacher"
    )
    InstitutionMembership.objects.create(
        institution=school_a, user=head_teacher, role=UserRole.HEAD_TEACHER
    )

    teacher = User.objects.create_user(phone_number="01711000002", pin="5829", name="Teacher User")
    InstitutionMembership.objects.create(institution=school_a, user=teacher, role=UserRole.TEACHER)

    staff = User.objects.create_user(phone_number="01711000003", pin="5829", name="Staff User")
    InstitutionMembership.objects.create(
        institution=school_a, user=staff, role=UserRole.AUTHORIZED_STAFF
    )

    student = User.objects.create_user(phone_number="01711000004", pin="5829", name="Student User")
    InstitutionMembership.objects.create(institution=school_a, user=student, role=UserRole.STUDENT)

    coaching_director = User.objects.create_user(
        phone_number="01711000005", pin="5829", name="Coaching Director"
    )
    InstitutionMembership.objects.create(
        institution=coaching, user=coaching_director, role=UserRole.COACHING_DIRECTOR
    )

    head_teacher_b = User.objects.create_user(
        phone_number="01711000006", pin="5829", name="Head Teacher B"
    )
    InstitutionMembership.objects.create(
        institution=school_b, user=head_teacher_b, role=UserRole.HEAD_TEACHER
    )

    return {
        "head_teacher": head_teacher,
        "teacher": teacher,
        "staff": staff,
        "student": student,
        "coaching_director": coaching_director,
        "head_teacher_b": head_teacher_b,
    }


# =============================================================================
# 1. Immutability Tests (Append-Only Invariants)
# =============================================================================


@pytest.mark.django_db
class TestAuditImmutability:
    def test_direct_save_on_existing_event_raises_permission_denied(self, institutions_setup):
        school_a, _, _ = institutions_setup
        event = record_audit_event(
            institution=school_a,
            action_code="test.action",
            entity_type="test_entity",
            entity_id="123",
        )

        event.action_code = "tampered.action"
        with pytest.raises(PermissionDenied, match="Audit events are immutable"):
            event.save()

    def test_direct_delete_raises_permission_denied(self, institutions_setup):
        school_a, _, _ = institutions_setup
        event = record_audit_event(
            institution=school_a,
            action_code="test.action",
            entity_type="test_entity",
            entity_id="123",
        )

        with pytest.raises(PermissionDenied, match="Audit events are append-only"):
            event.delete()

    def test_queryset_update_raises_permission_denied(self, institutions_setup):
        school_a, _, _ = institutions_setup
        record_audit_event(
            institution=school_a,
            action_code="test.action",
            entity_type="test_entity",
            entity_id="123",
        )

        with pytest.raises(PermissionDenied, match="Audit events are immutable"):
            AuditEvent.all_objects.filter(action_code="test.action").update(action_code="tampered")

    def test_queryset_delete_raises_permission_denied(self, institutions_setup):
        school_a, _, _ = institutions_setup
        record_audit_event(
            institution=school_a,
            action_code="test.action",
            entity_type="test_entity",
            entity_id="123",
        )

        with pytest.raises(PermissionDenied, match="Audit events are append-only"):
            AuditEvent.all_objects.filter(action_code="test.action").delete()


# =============================================================================
# 2. Payload Sanitization Tests (AUTH-004, D08 Section 9)
# =============================================================================


class TestPayloadSanitization:
    def test_sanitize_scrubs_all_credentials_and_secrets(self):
        raw_payload = {
            "user_id": 42,
            "phone_number": "+8801711000000",
            "pin": "1234",
            "new_pin": "5678",
            "old_pin": "0000",
            "password": "SecretPassword123!",
            "otp": "459201",
            "otp_code": "999888",
            "secret": "my-secret-key",
            "token": "bearer.token.jwt",
            "access_token": "token123",
            "refresh_token": "refresh123",
            "authorization": "Bearer xyz",
            "cookie": "sessionid=abcd1234",
            "nested": {
                "safe_field": "safe",
                "nested_pin": "9999",
                "nested_tokens": ["token1", "token2"],
            },
            "list_of_dicts": [
                {"id": 1, "otp_hash": "hash_val"},
                {"id": 2, "description": "normal"},
            ],
        }

        sanitized = sanitize_audit_payload(raw_payload)

        # Sensitive keys must be redacted
        assert sanitized["pin"] == "[REDACTED]"
        assert sanitized["new_pin"] == "[REDACTED]"
        assert sanitized["old_pin"] == "[REDACTED]"
        assert sanitized["password"] == "[REDACTED]"
        assert sanitized["otp"] == "[REDACTED]"
        assert sanitized["otp_code"] == "[REDACTED]"
        assert sanitized["secret"] == "[REDACTED]"
        assert sanitized["token"] == "[REDACTED]"
        assert sanitized["access_token"] == "[REDACTED]"
        assert sanitized["refresh_token"] == "[REDACTED]"
        assert sanitized["authorization"] == "[REDACTED]"
        assert sanitized["cookie"] == "[REDACTED]"
        assert sanitized["nested"]["nested_pin"] == "[REDACTED]"
        assert sanitized["list_of_dicts"][0]["otp_hash"] == "[REDACTED]"

        # Non-sensitive keys must remain preserved
        assert sanitized["user_id"] == 42
        assert sanitized["phone_number"] == "+8801711000000"
        assert sanitized["nested"]["safe_field"] == "safe"
        assert sanitized["list_of_dicts"][1]["description"] == "normal"

    def test_sanitize_set_payload(self):
        data = {"tags": {"normal_tag", "secret_tag"}}
        res = sanitize_audit_payload(data)
        assert isinstance(res["tags"], list)


# =============================================================================
# 3. Model Manager & Tenant Isolation Tests (PRD TEN-005, TEN-006)
# =============================================================================


@pytest.mark.django_db
class TestAuditTenantIsolation:
    def test_default_manager_scopes_to_active_tenant(self, institutions_setup):
        school_a, school_b, _ = institutions_setup

        event_a = record_audit_event(
            institution=school_a, action_code="action.a", entity_type="item", entity_id="1"
        )
        event_b = record_audit_event(
            institution=school_b, action_code="action.b", entity_type="item", entity_id="2"
        )

        with tenant_context(school_a.id):
            events = list(AuditEvent.objects.all())
            assert event_a in events
            assert event_b not in events

        with tenant_context(school_b.id):
            events = list(AuditEvent.objects.all())
            assert event_b in events
            assert event_a not in events

    def test_default_manager_denies_by_default_without_context(self, institutions_setup):
        school_a, _, _ = institutions_setup
        record_audit_event(
            institution=school_a, action_code="action.a", entity_type="item", entity_id="1"
        )
        clear_current_tenant()

        assert AuditEvent.objects.count() == 0
        assert AuditEvent.all_objects.count() >= 1

    def test_platform_events_not_leaked_to_tenant_scope(self, institutions_setup):
        school_a, _, _ = institutions_setup
        platform_event = record_audit_event(
            institution=None,
            action_code="platform.event",
            entity_type="system",
            entity_id="0",
        )

        with tenant_context(school_a.id):
            events = list(AuditEvent.objects.all())
            assert platform_event not in events

        assert platform_event in list(AuditEvent.objects.platform_events())
        assert platform_event in list(AuditEvent.objects.unscoped())
        assert "platform" in str(platform_event)

    def test_audit_event_str_with_tenant(self, institutions_setup):
        school_a, _, _ = institutions_setup
        event = record_audit_event(
            institution=school_a,
            action_code="test.str",
            entity_type="item",
            entity_id="1",
        )
        assert f"inst={school_a.id}" in str(event)
        # Test managers for_tenant
        assert event in list(AuditEvent.objects.for_tenant(school_a.id))
        assert event in list(AuditEvent.objects.all().for_tenant(school_a.id))
        assert event in list(AuditEvent.objects.all().unscoped())


# =============================================================================
# 4. Service Layer & Correlation Tracing Tests
# =============================================================================


@pytest.mark.django_db
class TestAuditService:
    def test_record_audit_event_infers_request_id_from_context(self, institutions_setup):
        school_a, _, _ = institutions_setup
        set_current_request_id("req-corr-trace-999")
        try:
            event = record_audit_event(
                institution=school_a,
                action_code="traced.action",
                entity_type="item",
                entity_id="10",
            )
            assert event.request_id == "req-corr-trace-999"
        finally:
            set_current_request_id("-")

    def test_get_audit_trail_filters(self, institutions_setup, users_setup):
        school_a, school_b, _ = institutions_setup
        users = users_setup
        head_teacher = users["head_teacher"]

        now = timezone.now()
        t1 = now - timedelta(hours=2)
        t2 = now - timedelta(hours=1)

        e1 = record_audit_event(
            institution=school_a,
            action_code="entity.created",
            entity_type="student",
            entity_id="s1",
            actor_user=head_teacher,
            source=AuditSource.API,
            occurred_at=t1,
        )
        e2 = record_audit_event(
            institution=school_a,
            action_code="entity.updated",
            entity_type="student",
            entity_id="s1",
            actor_user=head_teacher,
            source=AuditSource.JOB,
            occurred_at=t2,
        )
        # Event in school B
        record_audit_event(
            institution=school_b,
            action_code="entity.created",
            entity_type="student",
            entity_id="s2",
        )

        # Filter by action_code
        trail_action = list(get_audit_trail(school_a.id, action_code="entity.created"))
        assert len(trail_action) == 1
        assert trail_action[0].id == e1.id

        # Filter by entity_type & entity_id
        trail_entity = list(get_audit_trail(school_a.id, entity_type="student", entity_id="s1"))
        assert len(trail_entity) == 2

        # Filter by source
        trail_source = list(get_audit_trail(school_a.id, source=AuditSource.JOB))
        assert len(trail_source) == 1
        assert trail_source[0].id == e2.id

        # Filter by date range
        trail_date = list(
            get_audit_trail(
                school_a.id,
                start_date=t1 - timedelta(minutes=5),
                end_date=t1 + timedelta(minutes=5),
            )
        )
        assert len(trail_date) == 1
        assert trail_date[0].id == e1.id

        # Filter by actor_user_id & request_id
        trail_actor = list(get_audit_trail(school_a.id, actor_user_id=head_teacher.id))
        assert len(trail_actor) == 2

        e3 = record_audit_event(
            institution_id=school_a.id,
            action_code="custom.req",
            entity_type="test",
            request_id="custom-req-123",
            actor_label="Custom Service",
        )
        trail_req = list(get_audit_trail(school_a.id, request_id="custom-req-123"))
        assert len(trail_req) == 1
        assert trail_req[0].id == e3.id


# =============================================================================
# 5. REST API Role-Based Authorization Tests (D04 Section 5)
# =============================================================================


@pytest.mark.django_db
class TestAuditAPIAuthorization:
    def test_unauthenticated_request_returns_401(self, api_client, institutions_setup):
        school_a, _, _ = institutions_setup
        url = f"/api/v1/institutions/{school_a.id}/audit-logs/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_401_UNAUTHORIZED

    def test_student_role_denied_403(self, api_client, institutions_setup, users_setup):
        school_a, _, _ = institutions_setup
        api_client.force_authenticate(user=users_setup["student"])
        url = f"/api/v1/institutions/{school_a.id}/audit-logs/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_role_denied_403(self, api_client, institutions_setup, users_setup):
        school_a, _, _ = institutions_setup
        api_client.force_authenticate(user=users_setup["teacher"])
        url = f"/api/v1/institutions/{school_a.id}/audit-logs/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_head_teacher_allowed_200(self, api_client, institutions_setup, users_setup):
        school_a, _, _ = institutions_setup
        record_audit_event(
            institution=school_a,
            action_code="school.configured",
            entity_type="institution",
            entity_id=str(school_a.id),
        )
        api_client.force_authenticate(user=users_setup["head_teacher"])
        url = f"/api/v1/institutions/{school_a.id}/audit-logs/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_200_OK
        assert len(response.data) >= 1
        assert response.data[0]["action_code"] == "school.configured"

    def test_coaching_director_allowed_200(self, api_client, institutions_setup, users_setup):
        _, _, coaching = institutions_setup
        record_audit_event(
            institution=coaching,
            action_code="coaching.exam_created",
            entity_type="exam",
            entity_id="101",
        )
        api_client.force_authenticate(user=users_setup["coaching_director"])
        url = f"/api/v1/institutions/{coaching.id}/audit-logs/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_200_OK
        assert len(response.data) >= 1

    def test_authorized_staff_allowed_200(self, api_client, institutions_setup, users_setup):
        school_a, _, _ = institutions_setup
        record_audit_event(
            institution=school_a,
            action_code="staff.viewed",
            entity_type="report",
            entity_id="rpt-1",
        )
        api_client.force_authenticate(user=users_setup["staff"])
        url = f"/api/v1/institutions/{school_a.id}/audit-logs/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_200_OK

    def test_cross_tenant_access_denied_403(self, api_client, institutions_setup, users_setup):
        """Head Teacher of School A cannot access audit logs of School B."""
        _, school_b, _ = institutions_setup
        api_client.force_authenticate(user=users_setup["head_teacher"])
        url = f"/api/v1/institutions/{school_b.id}/audit-logs/"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_api_filtering_and_pagination(self, api_client, institutions_setup, users_setup):
        school_a, _, _ = institutions_setup
        api_client.force_authenticate(user=users_setup["head_teacher"])

        for i in range(5):
            record_audit_event(
                institution=school_a,
                action_code=f"item.action_{i}",
                entity_type="batch_test",
                entity_id=str(i),
            )

        url = f"/api/v1/institutions/{school_a.id}/audit-logs/?entity_type=batch_test&limit=2&offset=1"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_200_OK
        assert len(response.data) == 2

    def test_api_code_lookup_and_offset_alone(self, api_client, institutions_setup, users_setup):
        school_a, _, _ = institutions_setup
        api_client.force_authenticate(user=users_setup["head_teacher"])

        record_audit_event(
            institution=school_a,
            action_code="item.slug_test",
            entity_type="slug_test",
            entity_id="999",
        )

        url = f"/api/v1/institutions/{school_a.code}/audit-logs/?offset=0"
        response = api_client.get(url)
        assert response.status_code == status.HTTP_200_OK
        assert len(response.data) >= 1


# =============================================================================
# 6. Integration with apps.users.events Tests
# =============================================================================


@pytest.mark.django_db
class TestEventIntegration:
    def test_user_lifecycle_events_persist_audit_records(self, institutions_setup, users_setup):
        school_a, _, _ = institutions_setup
        user = users_setup["student"]

        # 1. Registration event
        log_user_registered(user, actor=None)
        reg_event = AuditEvent.all_objects.filter(
            action_code="user.registered", entity_id=str(user.id)
        ).first()
        assert reg_event is not None
        assert reg_event.entity_type == "user"

        # 2. PIN change event (zero plaintext pin check)
        log_pin_changed(user, actor=user)
        pin_event = AuditEvent.all_objects.filter(
            action_code="user.pin_changed", entity_id=str(user.id)
        ).first()
        assert pin_event is not None
        assert "1234" not in str(pin_event.after_data)

        # 3. OTP request event
        challenge = OTPChallenge.objects.create(
            phone_number="01711999888",
            purpose=OTPPurpose.LOGIN,
            otp_hash="hashed_secret",
            institution=school_a,
            resend_available_at=timezone.now() + timedelta(seconds=60),
            expires_at=timezone.now() + timedelta(minutes=5),
        )
        log_otp_requested(challenge)
        otp_event = AuditEvent.all_objects.filter(
            action_code="otp.requested", entity_id=str(challenge.id)
        ).first()
        assert otp_event is not None
        assert otp_event.institution_id == school_a.id

        # 4. Membership approval event
        membership = InstitutionMembership.all_objects.filter(user=user).first()
        log_membership_approved(membership, actor=users_setup["head_teacher"])
        mem_event = AuditEvent.all_objects.filter(
            action_code="membership.approved", entity_id=str(membership.id)
        ).first()
        assert mem_event is not None
        assert mem_event.institution_id == school_a.id

        # 5. Head Teacher leave override event
        class DummyLeave:
            id = uuid.uuid4()
            student_id = user.id
            institution_id = school_a.id
            status = "APPROVED"

        log_leave_override(
            DummyLeave(), actor=users_setup["head_teacher"], reason="Medical override approved"
        )
        leave_event = AuditEvent.all_objects.filter(action_code="leave.student.override").first()
        assert leave_event is not None
        assert leave_event.institution_id == school_a.id
        assert leave_event.metadata["reason"] == "Medical override approved"

        # 6. Restricted document deleted event
        class DummyDoc:
            id = uuid.uuid4()
            student_id = user.id
            institution_id = school_a.id
            title = "Birth Certificate"

        log_restricted_document_deleted(
            DummyDoc(), actor=users_setup["head_teacher"], reason="Superseded by NID"
        )
        doc_event = AuditEvent.all_objects.filter(action_code="student_document.deleted").first()
        assert doc_event is not None
        assert doc_event.institution_id == school_a.id
        assert doc_event.metadata["reason"] == "Superseded by NID"

        # 7. Guardian created event
        guardian = Guardian.all_objects.create(
            institution=school_a,
            name="Abdur Rahim",
            phone_number="+8801711223344",
        )
        log_guardian_created(guardian, actor=users_setup["staff"])
        g_event = AuditEvent.all_objects.filter(
            action_code="guardian.created", entity_id=str(guardian.id)
        ).first()
        assert g_event is not None
        assert g_event.institution_id == school_a.id
        assert g_event.after_data["guardian_name"] == "Abdur Rahim"
