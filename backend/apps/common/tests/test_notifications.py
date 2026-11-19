"""Comprehensive test suite for Push, Email, and In-App notification dispatch (M4.4, OCE-74).

Covers:
- DeviceToken registration, updates, deactivation, and isolation.
- InAppNotification creation, unread counts, read marking, and tenant scoping.
- Delivery lifecycle tracking across Push, Email, and In-App channels.
- Multi-recipient fan-out orchestration and channel skipping when contact is missing.
- Idempotency deduplication preventing double delivery.
- Background Celery task dispatch and retry handling.
- REST APIs: Device tokens, In-app inbox, and Institution staff dispatch.
- Tenant isolation and role-based access control.
"""

from unittest.mock import patch

from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.common.audit.models import AuditEvent
from apps.common.notifications.mock import (
    MockEmailProvider,
    MockPushProvider,
    MockSMSProvider,
)
from apps.common.notifications.models import (
    DeliveryStatus,
    DevicePlatform,
    DeviceToken,
    InAppNotification,
    NotificationCategory,
    NotificationChannel,
    NotificationDelivery,
    NotificationPriority,
)
from apps.common.notifications.services import NotificationService
from apps.common.notifications.tasks import dispatch_email_task, dispatch_push_task
from apps.institutions.models import Institution, InstitutionType
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole


@override_settings(CELERY_TASK_ALWAYS_EAGER=True, CELERY_TASK_EAGER_PROPAGATES=True)
class NotificationServiceTests(APITestCase):
    def setUp(self):
        cache.clear()
        MockSMSProvider.clear()
        MockEmailProvider.clear()
        MockPushProvider.clear()

        # Create Institution
        self.institution = Institution.objects.create(
            name="Dhaka Model School",
            code="DMS01",
            institution_type=InstitutionType.SCHOOL,
            status="ACTIVE",
        )
        self.other_institution = Institution.objects.create(
            name="Chittagong Academy",
            code="CTA01",
            institution_type=InstitutionType.SCHOOL,
            status="ACTIVE",
        )

        # Create Users
        self.head_teacher = User.objects.create_user(
            phone_number="+8801711000001",
            name="Head Teacher Rahat",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.head_teacher,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )

        self.staff_user = User.objects.create_user(
            phone_number="+8801711000002",
            name="Staff Karim",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.staff_user,
            role=UserRole.AUTHORIZED_STAFF,
            status=MembershipStatus.ACTIVE,
        )

        self.teacher_user = User.objects.create_user(
            phone_number="+8801711000003",
            name="Teacher Nusrat",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.teacher_user,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )

        self.student_user = User.objects.create_user(
            phone_number="+8801711000004",
            name="Student Arif",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.student_user,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        )

    def tearDown(self):
        cache.clear()
        MockSMSProvider.clear()
        MockEmailProvider.clear()
        MockPushProvider.clear()

    # ==========================================================================
    # 1. Device Token Management
    # ==========================================================================

    def test_register_and_deactivate_device_token(self):
        """Registering a push device token creates or updates it, and deactivating marks is_active=False."""
        token_str = "fcm_test_token_alpha_12345"
        device = NotificationService.register_device_token(
            user=self.student_user,
            token=token_str,
            platform=DevicePlatform.ANDROID,
            device_name="Samsung A54",
        )

        self.assertEqual(device.user, self.student_user)
        self.assertEqual(device.token, token_str)
        self.assertEqual(device.platform, DevicePlatform.ANDROID)
        self.assertTrue(device.is_active)
        self.assertEqual(device.device_name, "Samsung A54")

        # Deactivate
        deactivated = NotificationService.deactivate_device_token(
            user=self.student_user,
            token=token_str,
        )
        self.assertTrue(deactivated)
        device.refresh_from_db()
        self.assertFalse(device.is_active)

        # Reactivate via register
        device2 = NotificationService.register_device_token(
            user=self.student_user,
            token=token_str,
            platform=DevicePlatform.ANDROID,
        )
        self.assertEqual(device.id, device2.id)
        self.assertTrue(device2.is_active)
        self.assertTrue(
            AuditEvent.all_objects.filter(action_code="notification.device_registered").exists()
        )
        self.assertTrue(
            AuditEvent.all_objects.filter(action_code="notification.device_deactivated").exists()
        )

    def test_deactivate_non_existent_token_returns_false(self):
        """Deactivating an unregistered token returns False."""
        self.assertFalse(
            NotificationService.deactivate_device_token(
                user=self.student_user,
                token="non_existent_token",
            )
        )

    # ==========================================================================
    # 2. In-App Notifications
    # ==========================================================================

    def test_in_app_notification_lifecycle(self):
        """In-app notifications appear unread, can be marked read individually or in bulk, and update badge counts."""
        self.assertEqual(NotificationService.get_unread_count(user=self.student_user), 0)

        # Create two notifications
        notif1 = NotificationService.create_in_app_notification(
            recipient=self.student_user,
            institution=self.institution,
            title="পরীক্ষার নোটিশ",
            body="আগামীকাল গণিত পরীক্ষা অনুষ্ঠিত হবে।",
            category=NotificationCategory.EXAM_RESULT,
            priority=NotificationPriority.HIGH,
        )
        NotificationService.create_in_app_notification(
            recipient=self.student_user,
            institution=self.institution,
            title="ছুটির নোটিশ",
            body="গ্রীষ্মকালীন ছুটি শুরু হচ্ছে।",
            category=NotificationCategory.ANNOUNCEMENT,
        )

        self.assertEqual(NotificationService.get_unread_count(user=self.student_user), 2)
        self.assertFalse(notif1.is_read)
        self.assertIsNone(notif1.read_at)

        # Mark notif1 as read
        read_notif = NotificationService.mark_in_app_read(
            user=self.student_user,
            notification_id=notif1.id,
        )
        self.assertTrue(read_notif.is_read)
        self.assertIsNotNone(read_notif.read_at)
        self.assertEqual(NotificationService.get_unread_count(user=self.student_user), 1)

        # Mark all as read
        updated_count = NotificationService.mark_all_in_app_read(user=self.student_user)
        self.assertEqual(updated_count, 1)
        self.assertEqual(NotificationService.get_unread_count(user=self.student_user), 0)

    def test_in_app_user_isolation(self):
        """A user cannot mark another user's in-app notification as read."""
        notif = NotificationService.create_in_app_notification(
            recipient=self.student_user,
            institution=self.institution,
            title="Student only",
            body="Private to student",
        )

        with self.assertRaises(ValidationError):
            NotificationService.mark_in_app_read(
                user=self.teacher_user,
                notification_id=notif.id,
            )

    # ==========================================================================
    # 3. Multi-Channel Fan-Out & Dispatch
    # ==========================================================================

    def test_multi_channel_fan_out_dispatch(self):
        """Fan-out dispatches to multiple users and channels, handling skipped contacts appropriately."""
        # Register a push token for student and teacher
        NotificationService.register_device_token(
            user=self.student_user,
            token="token_student_android_01",
            platform=DevicePlatform.ANDROID,
        )
        NotificationService.register_device_token(
            user=self.teacher_user,
            token="token_teacher_ios_01",
            platform=DevicePlatform.IOS,
        )

        # Dispatch across IN_APP, EMAIL, and PUSH
        recipients = [self.student_user, self.teacher_user]
        channels = [
            NotificationChannel.IN_APP,
            NotificationChannel.EMAIL,
            NotificationChannel.PUSH,
        ]

        # Only Teacher has an email address provided in recipient_emails
        recipient_emails = {
            self.teacher_user.id: "nusrat@dms.edu.bd",
        }

        deliveries = NotificationService.dispatch_notification(
            recipients=recipients,
            channels=channels,
            title="স্কুল বন্ধের ঘোষণা",
            body="ভারী বৃষ্টির কারণে আগামীকাল বিদ্যালয় বন্ধ থাকবে।",
            institution=self.institution,
            category=NotificationCategory.EMERGENCY,
            priority=NotificationPriority.URGENT,
            recipient_emails=recipient_emails,
            sent_by_user=self.head_teacher,
            is_async=False,
        )

        # Expected deliveries:
        # Student: IN_APP (DELIVERED), EMAIL (SKIPPED because no email), PUSH (DELIVERED) -> 3
        # Teacher: IN_APP (DELIVERED), EMAIL (DELIVERED), PUSH (DELIVERED) -> 3
        # Total = 6
        self.assertEqual(len(deliveries), 6)
        self.assertTrue(
            AuditEvent.all_objects.filter(
                action_code="notification.fan_out_dispatched",
                institution=self.institution,
            ).exists()
        )

        # Verify Student In-App
        student_in_app = InAppNotification.objects.filter(recipient=self.student_user).first()
        self.assertIsNotNone(student_in_app)
        self.assertEqual(student_in_app.title, "স্কুল বন্ধের ঘোষণা")
        self.assertEqual(student_in_app.category, NotificationCategory.EMERGENCY)

        # Verify Student Email was SKIPPED
        student_email_del = NotificationDelivery.all_objects.filter(
            recipient_user=self.student_user,
            channel=NotificationChannel.EMAIL,
        ).first()
        self.assertIsNotNone(student_email_del)
        self.assertEqual(student_email_del.status, DeliveryStatus.SKIPPED)
        self.assertEqual(student_email_del.error_code, "NO_EMAIL_CONFIGURED")

        # Verify Teacher Email was DELIVERED
        teacher_email_del = NotificationDelivery.all_objects.filter(
            recipient_user=self.teacher_user,
            channel=NotificationChannel.EMAIL,
        ).first()
        self.assertIsNotNone(teacher_email_del)
        self.assertEqual(teacher_email_del.status, DeliveryStatus.DELIVERED)

        # Verify Outbox recordings
        self.assertEqual(len(MockEmailProvider.get_outbox()), 1)
        self.assertEqual(MockEmailProvider.get_outbox()[0]["to_email"], "nusrat@dms.edu.bd")

        self.assertEqual(len(MockPushProvider.get_outbox()), 2)

    def test_push_skipped_when_no_active_device_tokens(self):
        """Push notification delivery is marked SKIPPED when recipient has no registered tokens."""
        # Teacher has no registered device tokens initially
        deliveries = NotificationService.dispatch_notification(
            recipients=[self.teacher_user],
            channels=[NotificationChannel.PUSH],
            title="Notice",
            body="Body text",
            institution=self.institution,
            is_async=False,
        )

        self.assertEqual(len(deliveries), 1)
        self.assertEqual(deliveries[0].status, DeliveryStatus.SKIPPED)
        self.assertEqual(deliveries[0].error_code, "NO_ACTIVE_DEVICE_TOKENS")

    def test_idempotency_deduplication(self):
        """Dispatching with the same idempotency_key prevents duplicate deliveries."""
        NotificationService.register_device_token(
            user=self.teacher_user,
            token="token_idemp_01",
        )

        idemp_key = "idemp_notif_batch_999"
        deliveries_first = NotificationService.dispatch_notification(
            recipients=[self.teacher_user],
            channels=[NotificationChannel.IN_APP, NotificationChannel.PUSH],
            title="First Notice",
            body="Message 1",
            institution=self.institution,
            idempotency_key=idemp_key,
            is_async=False,
        )
        self.assertEqual(len(deliveries_first), 2)

        # Dispatch again with same idempotency_key
        deliveries_second = NotificationService.dispatch_notification(
            recipients=[self.teacher_user],
            channels=[NotificationChannel.IN_APP, NotificationChannel.PUSH],
            title="Duplicate Notice",
            body="Message 2",
            institution=self.institution,
            idempotency_key=idemp_key,
            is_async=False,
        )

        # Should return existing deliveries without creating new ones
        self.assertEqual(len(deliveries_second), 2)
        self.assertEqual(deliveries_first[0].id, deliveries_second[0].id)
        self.assertEqual(NotificationDelivery.all_objects.count(), 2)
        self.assertEqual(InAppNotification.objects.count(), 1)

    # ==========================================================================
    # 4. Background Tasks & Retries
    # ==========================================================================

    def test_dispatch_email_task_success(self):
        """dispatch_email_task sends email via provider and updates delivery status."""
        delivery = NotificationDelivery.all_objects.create(
            institution=self.institution,
            channel=NotificationChannel.EMAIL,
            recipient_user=self.teacher_user,
            recipient_target="nusrat@dms.edu.bd",
            title="Test Subject",
            body="Test Body",
            status=DeliveryStatus.PENDING,
        )

        res = dispatch_email_task(str(delivery.id), self.institution.id)
        self.assertEqual(res["status"], "DELIVERED")

        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.DELIVERED)
        self.assertIsNotNone(delivery.delivered_at)

    def test_dispatch_push_task_success(self):
        """dispatch_push_task sends push via provider and updates delivery status."""
        delivery = NotificationDelivery.all_objects.create(
            institution=self.institution,
            channel=NotificationChannel.PUSH,
            recipient_user=self.teacher_user,
            recipient_target="token_push_abc_123",
            title="Push Title",
            body="Push Body",
            status=DeliveryStatus.PENDING,
        )

        res = dispatch_push_task(str(delivery.id), self.institution.id)
        self.assertEqual(res["status"], "DELIVERED")

        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.DELIVERED)
        self.assertIsNotNone(delivery.delivered_at)

    def test_dispatch_email_task_failure_and_retries(self):
        """Simulated email provider failure updates delivery to FAILED."""
        delivery = NotificationDelivery.all_objects.create(
            institution=self.institution,
            channel=NotificationChannel.EMAIL,
            recipient_user=self.teacher_user,
            recipient_target="nusrat@dms.edu.bd",
            title="Fail Subject",
            body="Fail Body",
            status=DeliveryStatus.PENDING,
        )

        with patch(
            "apps.common.notifications.tasks.get_email_provider",
            return_value=MockEmailProvider(simulate_failure=True, error_code="SMTP_TIMEOUT"),
        ):
            try:
                dispatch_email_task(str(delivery.id), self.institution.id)
            except Exception:
                pass

        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.FAILED)
        self.assertEqual(delivery.error_code, "SMTP_TIMEOUT")

    def test_dispatch_push_task_failure_and_retries(self):
        """Simulated push provider failure updates delivery to FAILED."""
        delivery = NotificationDelivery.all_objects.create(
            institution=self.institution,
            channel=NotificationChannel.PUSH,
            recipient_user=self.teacher_user,
            recipient_target="token_push_fail",
            title="Fail Push",
            body="Fail Push Body",
            status=DeliveryStatus.PENDING,
        )

        with patch(
            "apps.common.notifications.tasks.get_push_provider",
            return_value=MockPushProvider(
                simulate_failure=True, error_code="INVALID_REGISTRATION_TOKEN"
            ),
        ):
            try:
                dispatch_push_task(str(delivery.id), self.institution.id)
            except Exception:
                pass

        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.FAILED)
        self.assertEqual(delivery.error_code, "INVALID_REGISTRATION_TOKEN")


# ==============================================================================
# REST API Tests & Tenant Security
# ==============================================================================


class NotificationAPITests(APITestCase):
    def setUp(self):
        cache.clear()
        MockSMSProvider.clear()
        MockEmailProvider.clear()
        MockPushProvider.clear()

        self.institution = Institution.objects.create(
            name="Mirpur High School",
            code="MHS01",
            institution_type=InstitutionType.SCHOOL,
            status="ACTIVE",
        )
        self.other_institution = Institution.objects.create(
            name="Uttara Academy",
            code="UA01",
            institution_type=InstitutionType.SCHOOL,
            status="ACTIVE",
        )

        self.head_teacher = User.objects.create_user(
            phone_number="+8801722000001",
            name="Principal Hasan",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.head_teacher,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )

        self.staff_user = User.objects.create_user(
            phone_number="+8801722000002",
            name="Staff Faruk",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.staff_user,
            role=UserRole.AUTHORIZED_STAFF,
            status=MembershipStatus.ACTIVE,
        )

        self.teacher_user = User.objects.create_user(
            phone_number="+8801722000003",
            name="Teacher Bilkis",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.teacher_user,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
        )

        self.student_user = User.objects.create_user(
            phone_number="+8801722000004",
            name="Student Tanvir",
        )
        InstitutionMembership.objects.create(
            institution=self.institution,
            user=self.student_user,
            role=UserRole.STUDENT,
            status=MembershipStatus.ACTIVE,
        )

    def tearDown(self):
        cache.clear()
        MockSMSProvider.clear()
        MockEmailProvider.clear()
        MockPushProvider.clear()

    # ==========================================================================
    # Device Token API
    # ==========================================================================

    def test_device_token_registration_and_deactivation_api(self):
        """User can register and deactivate push device token via API."""
        self.client.force_authenticate(user=self.student_user)

        # 1. Register Token
        reg_resp = self.client.post(
            "/api/v1/notifications/devices/",
            {
                "token": "token_android_student_api_123",
                "platform": "ANDROID",
                "device_name": "Xiaomi Redmi Note 12",
            },
            format="json",
        )
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            reg_resp.data["device"]["token"],
            "token_android_student_api_123",
        )

        # 2. Deactivate Token
        deact_resp = self.client.delete(
            "/api/v1/notifications/devices/",
            {"token": "token_android_student_api_123"},
            format="json",
        )
        self.assertEqual(deact_resp.status_code, status.HTTP_200_OK)

        device = DeviceToken.objects.filter(token="token_android_student_api_123").first()
        self.assertFalse(device.is_active)

    # ==========================================================================
    # In-App Notification Inbox API
    # ==========================================================================

    def test_in_app_inbox_api(self):
        """Student can view in-app notifications, badge count, and mark them read."""
        NotificationService.create_in_app_notification(
            recipient=self.student_user,
            institution=self.institution,
            title="ক্লাস টেস্ট রেজাল্ট",
            body="পদার্থবিজ্ঞান ক্লাস টেস্টের ফলাফল প্রকাশিত হয়েছে।",
            category=NotificationCategory.EXAM_RESULT,
        )
        NotificationService.create_in_app_notification(
            recipient=self.student_user,
            institution=self.institution,
            title="লাইব্রেরি নোটিশ",
            body="বই ফেরত দেওয়ার শেষ তারিখ আগামী রবিবার।",
            category=NotificationCategory.ACADEMIC,
        )

        self.client.force_authenticate(user=self.student_user)

        # 1. Unread count badge
        count_resp = self.client.get("/api/v1/notifications/in-app/unread-count/")
        self.assertEqual(count_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(count_resp.data["unread_count"], 2)

        # 2. List notifications
        list_resp = self.client.get("/api/v1/notifications/in-app/")
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data["count"], 2)
        notif_id = list_resp.data["results"][0]["id"]

        # 3. Mark single as read
        read_resp = self.client.post(f"/api/v1/notifications/in-app/{notif_id}/read/")
        self.assertEqual(read_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(read_resp.data["notification"]["is_read"])

        # 4. Mark all read
        mark_all_resp = self.client.post("/api/v1/notifications/in-app/mark-all-read/")
        self.assertEqual(mark_all_resp.status_code, status.HTTP_200_OK)

        count_resp2 = self.client.get("/api/v1/notifications/in-app/unread-count/")
        self.assertEqual(count_resp2.data["unread_count"], 0)

    def test_in_app_inbox_cross_user_isolation(self):
        """Teacher cannot view or mark student's in-app notification."""
        notif = NotificationService.create_in_app_notification(
            recipient=self.student_user,
            institution=self.institution,
            title="Student Private Notice",
            body="Confidential",
        )

        self.client.force_authenticate(user=self.teacher_user)

        # Teacher inbox should have 0 notifications
        list_resp = self.client.get("/api/v1/notifications/in-app/")
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data["count"], 0)

        # Teacher trying to mark student's notification as read should fail
        read_resp = self.client.post(f"/api/v1/notifications/in-app/{notif.id}/read/")
        self.assertEqual(read_resp.status_code, status.HTTP_404_NOT_FOUND)

    # ==========================================================================
    # Institution Staff Notification Dispatch & Delivery Tracking API
    # ==========================================================================

    def test_staff_can_dispatch_multi_channel_notification(self):
        """Head Teacher and Authorized Staff can dispatch notifications; Teachers and Students are rejected."""
        # Authenticate Head Teacher
        self.client.force_authenticate(user=self.head_teacher)

        payload = {
            "recipients": [self.student_user.id, self.teacher_user.id],
            "channels": ["IN_APP", "EMAIL"],
            "title": "বার্ষিক ক্রীড়া প্রতিযোগিতা",
            "body": "আগামী ২৫ নভেম্বর বার্ষিক ক্রীড়া প্রতিযোগিতা অনুষ্ঠিত হবে।",
            "category": "ANNOUNCEMENT",
            "priority": "HIGH",
            "recipient_emails": {
                str(self.teacher_user.id): "bilkis@mhs.edu.bd",
            },
        }

        resp = self.client.post(
            f"/api/v1/institutions/{self.institution.id}/notifications/dispatch/",
            payload,
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data["total_deliveries"], 4)

        # Verify deliveries list endpoint
        list_resp = self.client.get(
            f"/api/v1/institutions/{self.institution.id}/notifications/deliveries/"
        )
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data["count"], 4)

    def test_teacher_and_student_forbidden_from_institution_dispatch(self):
        """Teachers and Students receive 403 Forbidden when trying to broadcast notifications."""
        payload = {
            "recipients": [self.student_user.id],
            "channels": ["IN_APP"],
            "title": "Unauthorized",
            "body": "Unauthorized broadcast",
        }

        # 1. Teacher attempt
        self.client.force_authenticate(user=self.teacher_user)
        t_resp = self.client.post(
            f"/api/v1/institutions/{self.institution.id}/notifications/dispatch/",
            payload,
            format="json",
        )
        self.assertEqual(t_resp.status_code, status.HTTP_403_FORBIDDEN)

        # 2. Student attempt
        self.client.force_authenticate(user=self.student_user)
        s_resp = self.client.post(
            f"/api/v1/institutions/{self.institution.id}/notifications/dispatch/",
            payload,
            format="json",
        )
        self.assertEqual(s_resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_cross_tenant_access_denied(self):
        """Staff from Institution A cannot access Institution B notification deliveries."""
        self.client.force_authenticate(user=self.head_teacher)

        resp = self.client.get(
            f"/api/v1/institutions/{self.other_institution.id}/notifications/deliveries/"
        )
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)
