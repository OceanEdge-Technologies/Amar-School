"""Automated unit and integration tests for SMS Gateway Adapter & Delivery Reliability (M4.3, OCE-73).

Derived from:
- D14 Dual-Role Redis Topology & Multi-Tenant Key Namespacing
- D17 Zero-Cost Local Mocks (SMS, Push, Email, Storage, AI)
- D06 Database Design
- D08 Authentication & Security Section 7, 9
- D04 Roles and Permissions Section 5 (SMS & Communications Management)
- PRD FR-003, FR-023, NFR-003, NFR-007, AUTHZ-001, AUTHZ-002, AUTHZ-008
"""

from __future__ import annotations

from unittest.mock import patch

import pytest
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.audit.models import AuditEvent
from apps.common.notifications import (
    MockSMSProvider,
    SMSDeliveryStatus,
    SMSMessage,
    SMSPurpose,
    SMSService,
    calculate_sms_parts,
    dispatch_bulk_sms_task,
    dispatch_sms_task,
    is_gsm7_text,
)
from apps.common.notifications.services import (
    MAX_SMS_PER_RECIPIENT_HOURLY,
    SMSRateLimitExceededError,
    mask_sensitive_sms_content,
)
from apps.institutions.context import clear_current_tenant
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import InstitutionMembership, User, UserRole

# =============================================================================
# 1. SMS Encoding & Multipart Calculation Tests
# =============================================================================


class TestSMSEncoding:
    def test_gsm7_character_detection(self):
        """Standard English ASCII and punctuation detect as GSM-7."""
        assert is_gsm7_text("Hello Amar School 123! @#$%")
        # Extended character
        assert is_gsm7_text("Total price: 100 €")
        # Bangla characters must NOT be GSM-7
        assert not is_gsm7_text("আমার স্কুল")
        assert not is_gsm7_text("ফলাফল প্রকাশিত")

    def test_gsm7_single_part_boundary(self):
        """GSM-7 message <= 160 characters is 1 part."""
        text_160 = "A" * 160
        parts, encoding, length = calculate_sms_parts(text_160)
        assert parts == 1
        assert encoding == "GSM-7"
        assert length == 160

    def test_gsm7_multi_part_boundary(self):
        """GSM-7 message > 160 characters splits into 153-char concatenated parts."""
        text_161 = "A" * 161
        parts, encoding, length = calculate_sms_parts(text_161)
        assert parts == 2
        assert encoding == "GSM-7"
        assert length == 161

        text_306 = "A" * 306  # 153 * 2
        parts, _, _ = calculate_sms_parts(text_306)
        assert parts == 2

        text_307 = "A" * 307
        parts, _, _ = calculate_sms_parts(text_307)
        assert parts == 3

    def test_gsm7_extended_characters_counted_as_two(self):
        """Extended characters like € or { count as 2 chars in GSM-7."""
        # 159 normal chars + 1 euro symbol = 161 effective chars -> 2 parts
        text = "A" * 159 + "€"
        parts, encoding, length = calculate_sms_parts(text)
        assert parts == 2
        assert encoding == "GSM-7"
        assert length == 161

    def test_ucs2_bangla_single_part_boundary(self):
        """Bangla UCS-2 message <= 70 characters is 1 part."""
        bangla_text = "আপনার সন্তানের আজকের উপস্থিতি: উপস্থিত।"  # 39 chars
        parts, encoding, length = calculate_sms_parts(bangla_text)
        assert parts == 1
        assert encoding == "UCS-2"
        assert length == len(bangla_text)

    def test_ucs2_bangla_multi_part_boundary(self):
        """Bangla UCS-2 message > 70 characters splits into 67-char concatenated parts."""
        bangla_71 = "ক" * 71
        parts, encoding, length = calculate_sms_parts(bangla_71)
        assert parts == 2
        assert encoding == "UCS-2"
        assert length == 71

        bangla_134 = "ক" * 134  # 67 * 2
        parts, _, _ = calculate_sms_parts(bangla_134)
        assert parts == 2

        bangla_135 = "ক" * 135
        parts, _, _ = calculate_sms_parts(bangla_135)
        assert parts == 3


# =============================================================================
# 2. Content Redaction & Sensitive Masking Tests
# =============================================================================


class TestSMSContentMasking:
    def test_otp_code_is_masked(self):
        """Raw verification code in OTP SMS is masked with asterisks."""
        raw_text = "Amar School verification code: 582914. Valid for 5 minutes."
        masked = mask_sensitive_sms_content(raw_text, SMSPurpose.OTP)
        assert "582914" not in masked
        assert "******" in masked

    def test_general_announcement_is_not_masked(self):
        """Normal announcements and attendance notices retain full text."""
        notice = "School will remain closed tomorrow due to heavy rainfall."
        masked = mask_sensitive_sms_content(notice, SMSPurpose.GENERAL_ANNOUNCEMENT)
        assert masked == notice


# =============================================================================
# 3. Service Layer, Idempotency & Rate Limiting Tests
# =============================================================================


@pytest.fixture
def sms_test_env():
    clear_current_tenant()
    cache.clear()
    MockSMSProvider.clear()

    school_a = Institution.objects.create(
        name="Dhaka Model School",
        code="dms-sms",
        institution_type=InstitutionType.SCHOOL,
    )
    school_b = Institution.objects.create(
        name="Chittagong High School",
        code="chs-sms",
        institution_type=InstitutionType.SCHOOL,
    )

    head_teacher = User.objects.create_user(
        phone_number="01711100001", pin="5829", name="Head Teacher"
    )
    ht_mem = InstitutionMembership.objects.create(
        institution=school_a, user=head_teacher, role=UserRole.HEAD_TEACHER
    )

    teacher = User.objects.create_user(phone_number="01711100002", pin="5829", name="Teacher User")
    teacher_mem = InstitutionMembership.objects.create(
        institution=school_a, user=teacher, role=UserRole.TEACHER
    )

    staff = User.objects.create_user(
        phone_number="01711100003", pin="5829", name="Authorized Staff"
    )
    staff_mem = InstitutionMembership.objects.create(
        institution=school_a, user=staff, role=UserRole.AUTHORIZED_STAFF
    )

    student = User.objects.create_user(phone_number="01711100004", pin="5829", name="Student User")
    student_mem = InstitutionMembership.objects.create(
        institution=school_a, user=student, role=UserRole.STUDENT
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
    }


@pytest.mark.django_db
class TestSMSService:
    def test_send_single_sms_success_and_audit(self, sms_test_env):
        """send_single_sms records message, delivers via provider, and records audit event."""
        env = sms_test_env
        school = env["school_a"]
        user = env["head_teacher"]

        sms_record = SMSService.send_single_sms(
            recipient_phone="01712345678",
            message_text="বার্ষিক পরীক্ষার ফলাফল প্রকাশিত হয়েছে।",
            purpose=SMSPurpose.RESULT_NOTICE,
            institution=school,
            sent_by_user=user,
        )

        assert sms_record.id is not None
        assert sms_record.recipient_phone == "+8801712345678"
        assert sms_record.status == SMSDeliveryStatus.DELIVERED
        assert sms_record.parts_count == 1
        assert sms_record.encoding == "UCS-2"
        assert sms_record.sent_at is not None
        assert sms_record.delivered_at is not None

        # Verify Audit Log
        audit_qs = AuditEvent.all_objects.filter(
            institution_id=school.id,
            action_code="sms.dispatched",
            entity_id=str(sms_record.id),
        )
        assert audit_qs.count() == 1
        ev = audit_qs.first()
        assert ev.metadata["recipient"] == "+8801712345678"
        assert ev.metadata["purpose"] == SMSPurpose.RESULT_NOTICE

    def test_send_single_sms_otp_masking_in_db(self, sms_test_env):
        """OTP codes are masked in database persistence but delivered unmasked to provider."""
        school = sms_test_env["school_a"]

        sms_record = SMSService.send_single_sms(
            recipient_phone="01712345678",
            message_text="Amar School verification code: 928374. Valid for 5 minutes.",
            purpose=SMSPurpose.OTP,
            institution=school,
        )

        assert "928374" not in sms_record.message_text
        assert "******" in sms_record.message_text

        # Provider outbox received actual message text for delivery
        outbox = MockSMSProvider.get_outbox()
        assert len(outbox) == 1
        assert "928374" in outbox[0]["message_text"]

    def test_send_single_sms_idempotency_deduplication(self, sms_test_env):
        """Duplicate dispatch with same idempotency key returns existing record without duplicate send."""
        school = sms_test_env["school_a"]
        key = "idemp_sms_tx_001"

        sms1 = SMSService.send_single_sms(
            recipient_phone="01712345678",
            message_text="First dispatch",
            purpose=SMSPurpose.GENERAL_ANNOUNCEMENT,
            institution=school,
            idempotency_key=key,
        )

        # Second dispatch with identical key
        sms2 = SMSService.send_single_sms(
            recipient_phone="01712345678",
            message_text="Duplicate dispatch",
            purpose=SMSPurpose.GENERAL_ANNOUNCEMENT,
            institution=school,
            idempotency_key=key,
        )

        assert sms1.id == sms2.id
        # Outbox should have received only ONE SMS
        assert len(MockSMSProvider.get_outbox()) == 1

    def test_send_single_sms_rate_limiting(self, sms_test_env):
        """Exceeding MAX_SMS_PER_RECIPIENT_HOURLY triggers SMSRateLimitExceededError."""
        school = sms_test_env["school_a"]
        phone = "01719999999"

        # Simulate reaching limit
        cache_key = f"as:ratelimit:sms:recipient:+88{phone}"
        cache.set(cache_key, MAX_SMS_PER_RECIPIENT_HOURLY, timeout=3600)

        with pytest.raises(SMSRateLimitExceededError) as exc:
            SMSService.send_single_sms(
                recipient_phone=phone,
                message_text="Too many messages",
                institution=school,
            )
        assert "Rate limit exceeded" in str(exc.value)

    def test_send_single_sms_gateway_failure_handling(self, sms_test_env):
        """Gateway failure updates record status to FAILED and logs audit event."""
        school = sms_test_env["school_a"]

        with patch("apps.common.notifications.services.get_sms_provider") as mock_get_provider:
            mock_get_provider.return_value = MockSMSProvider(simulate_failure=True)

            sms_record = SMSService.send_single_sms(
                recipient_phone="01712345678",
                message_text="Test Failure",
                institution=school,
            )

            assert sms_record.status == SMSDeliveryStatus.FAILED
            assert "Simulated mock gateway failure" in sms_record.error_message

            # Failure audit event emitted
            assert AuditEvent.all_objects.filter(
                institution_id=school.id,
                action_code="sms.failed",
                entity_id=str(sms_record.id),
            ).exists()

    def test_send_bulk_sms_creates_records_and_enqueues(self, sms_test_env):
        """send_bulk_sms validates, deduplicates, and enqueues bulk messages."""
        school = sms_test_env["school_a"]
        recipients = ["01711111111", "01722222222", "01711111111", "invalid-phone"]

        records = SMSService.send_bulk_sms(
            recipient_phones=recipients,
            message_text="Emergency announcement: school closed.",
            purpose=SMSPurpose.EMERGENCY,
            institution=school,
            idempotency_key_prefix="bulk_batch_1",
        )

        # 2 unique valid phones
        assert len(records) == 2
        phones = {r.recipient_phone for r in records}
        assert phones == {"+8801711111111", "+8801722222222"}


# =============================================================================
# 4. Celery Background Task & Retry Tests
# =============================================================================


@pytest.mark.django_db
class TestSMSTasks:
    def test_dispatch_sms_task_success(self, sms_test_env):
        """dispatch_sms_task executes delivery and updates message to DELIVERED."""
        school = sms_test_env["school_a"]
        sms_record = SMSMessage.all_objects.create(
            institution=school,
            recipient_phone="+8801712345678",
            message_text="Task test",
            status=SMSDeliveryStatus.PENDING,
        )

        result = dispatch_sms_task.apply(
            args=[str(sms_record.id), "Task test"],
            kwargs={"institution_id": school.id},
            throw=True,
        ).get()

        assert result["status"] == SMSDeliveryStatus.DELIVERED
        sms_record.refresh_from_db()
        assert sms_record.status == SMSDeliveryStatus.DELIVERED

    def test_dispatch_bulk_sms_task_success(self, sms_test_env):
        """dispatch_bulk_sms_task delivers all records and emits bulk audit event."""
        school = sms_test_env["school_a"]

        r1 = SMSMessage.all_objects.create(
            institution=school,
            recipient_phone="+8801711111111",
            message_text="Bulk msg",
            status=SMSDeliveryStatus.PENDING,
        )
        r2 = SMSMessage.all_objects.create(
            institution=school,
            recipient_phone="+8801722222222",
            message_text="Bulk msg",
            status=SMSDeliveryStatus.PENDING,
        )

        result = dispatch_bulk_sms_task.apply(
            args=[[str(r1.id), str(r2.id)], "Bulk msg"],
            kwargs={"institution_id": school.id},
            throw=True,
        ).get()

        assert result["total"] == 2
        assert result["delivered"] == 2
        assert result["failed"] == 0

        assert AuditEvent.all_objects.filter(
            institution_id=school.id,
            action_code="sms.bulk_dispatched",
        ).exists()


# =============================================================================
# 5. REST API & Multi-Tenant Authorization Tests
# =============================================================================


@pytest.mark.django_db
class TestSMSAPI:
    def setup_method(self):
        self.client = APIClient()

    def test_unauthenticated_request_rejected(self, sms_test_env):
        """Unauthenticated requests are rejected with 401."""
        school = sms_test_env["school_a"]
        res = self.client.get(f"/api/v1/institutions/{school.id}/sms/")
        assert res.status_code == status.HTTP_401_UNAUTHORIZED

    def test_cross_tenant_access_denied(self, sms_test_env):
        """User from School A cannot access School B's SMS records."""
        school_b = sms_test_env["school_b"]
        head_teacher_a = sms_test_env["head_teacher"]

        self.client.force_authenticate(user=head_teacher_a)
        res = self.client.get(f"/api/v1/institutions/{school_b.id}/sms/")
        assert res.status_code == status.HTTP_403_FORBIDDEN

    def test_teacher_and_student_forbidden_from_sms_endpoints(self, sms_test_env):
        """Teachers and Students cannot list or send SMS (403 Forbidden)."""
        school = sms_test_env["school_a"]

        # 1. Teacher -> 403
        self.client.force_authenticate(user=sms_test_env["teacher"])
        res = self.client.get(f"/api/v1/institutions/{school.id}/sms/")
        assert res.status_code == status.HTTP_403_FORBIDDEN

        res = self.client.post(
            f"/api/v1/institutions/{school.id}/sms/send/",
            {"recipient_phone": "01712345678", "message_text": "Teacher sending"},
        )
        assert res.status_code == status.HTTP_403_FORBIDDEN

        # 2. Student -> 403
        self.client.force_authenticate(user=sms_test_env["student"])
        res = self.client.get(f"/api/v1/institutions/{school.id}/sms/")
        assert res.status_code == status.HTTP_403_FORBIDDEN

    def test_head_teacher_and_authorized_staff_can_list_and_send(self, sms_test_env):
        """Head Teacher and Authorized Staff can view and send SMS."""
        school = sms_test_env["school_a"]

        # 1. Head Teacher sends single SMS
        self.client.force_authenticate(user=sms_test_env["head_teacher"])
        res = self.client.post(
            f"/api/v1/institutions/{school.id}/sms/send/",
            {
                "recipient_phone": "01712345678",
                "message_text": "অভিভাবক সমাবেশ আগামী রবিবার।",
                "purpose": SMSPurpose.GENERAL_ANNOUNCEMENT,
            },
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        assert res.data["recipient_phone"] == "+8801712345678"
        assert res.data["status"] == SMSDeliveryStatus.DELIVERED

        # 2. Authorized Staff sends bulk SMS
        self.client.force_authenticate(user=sms_test_env["staff"])
        res = self.client.post(
            f"/api/v1/institutions/{school.id}/sms/send/",
            {
                "recipient_phones": ["01711111111", "01722222222"],
                "message_text": "স্কুল ফি প্রদানের নোটিশ।",
                "purpose": SMSPurpose.GENERAL_ANNOUNCEMENT,
            },
            format="json",
        )
        assert res.status_code == status.HTTP_201_CREATED
        assert res.data["total"] == 2

        # 3. List messages with filter
        list_res = self.client.get(
            f"/api/v1/institutions/{school.id}/sms/?purpose={SMSPurpose.GENERAL_ANNOUNCEMENT}"
        )
        assert list_res.status_code == status.HTTP_200_OK
        assert len(list_res.data) >= 1
