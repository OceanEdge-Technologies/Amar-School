"""Provider tests for Brevo SMTP and MuthoSMS (OCE-55)."""

from unittest.mock import Mock, patch

import pytest
import requests
from django.core import mail
from django.core.mail import get_connection
from django.test import override_settings

from apps.common.notifications.bulksmsbd import BulkSMSBDProvider
from apps.common.notifications.encoding import calculate_sms_parts
from apps.common.notifications.factory import get_email_provider, get_sms_provider
from apps.common.notifications.mock import MockEmailProvider, MockSMSProvider
from apps.common.notifications.models import (
    DeliveryStatus,
    NotificationChannel,
    NotificationDelivery,
)
from apps.common.notifications.muthosms import MuthoSMSProvider
from apps.common.notifications.smtp import SMTPEmailProvider
from apps.common.notifications.tasks import dispatch_email_task

SECRET_URL = "https://muthosms.example/api/send?apikey=SUPER_SECRET"


@pytest.mark.django_db
class TestMuthoSMSProvider:
    @override_settings(MUTHOSMS_API_URL=SECRET_URL, SMS_BACKEND="muthosms")
    def test_success_request_parameters_and_normalization(self):
        response = Mock()
        response.raise_for_status.return_value = None
        response.json.return_value = {"result": "Success"}
        with patch("apps.common.notifications.muthosms.requests.get", return_value=response) as get:
            result = MuthoSMSProvider().send_sms("01712345678", "বাংলা বার্তা")

        assert result.success
        assert result.status == "DELIVERED"
        get.assert_called_once()
        args, kwargs = get.call_args
        assert args[0] == SECRET_URL
        assert kwargs["params"] == {
            "tono": "8801712345678",
            "smsbody": "বাংলা বার্তা",
            "ismask": "no",
        }
        assert kwargs["timeout"] == 10
        parts, encoding, _ = calculate_sms_parts("বাংলা বার্তা")
        assert result.parts_count == parts
        assert encoding == "UCS-2"

    @override_settings(MUTHOSMS_API_URL=SECRET_URL, SMS_BACKEND="muthosms")
    def test_provider_rejection_is_safe(self):
        response = Mock()
        response.raise_for_status.return_value = None
        response.json.return_value = {"result": "Failed", "detail": "account disabled"}
        with patch("apps.common.notifications.muthosms.requests.get", return_value=response):
            result = MuthoSMSProvider().send_sms("01712345678", "test")
        assert not result.success
        assert result.error_code == "MUTHOSMS_REJECTED"
        assert SECRET_URL not in str(result.__dict__)
        assert "SUPER_SECRET" not in str(result.__dict__)

    @override_settings(MUTHOSMS_API_URL=SECRET_URL, SMS_BACKEND="muthosms")
    def test_timeout_http_error_and_invalid_json(self):
        with patch(
            "apps.common.notifications.muthosms.requests.get",
            side_effect=requests.Timeout(SECRET_URL),
        ):
            timeout = MuthoSMSProvider().send_sms("01712345678", "test")
        assert timeout.error_code == "MUTHOSMS_TIMEOUT"
        assert "SUPER_SECRET" not in str(timeout.__dict__)

        response = Mock()
        response.raise_for_status.side_effect = requests.HTTPError(SECRET_URL)
        with patch("apps.common.notifications.muthosms.requests.get", return_value=response):
            http_error = MuthoSMSProvider().send_sms("01712345678", "test")
        assert http_error.error_code == "MUTHOSMS_HTTP_ERROR"
        assert "SUPER_SECRET" not in str(http_error.__dict__)

        response = Mock()
        response.raise_for_status.return_value = None
        response.json.side_effect = ValueError(SECRET_URL)
        with patch("apps.common.notifications.muthosms.requests.get", return_value=response):
            invalid = MuthoSMSProvider().send_sms("01712345678", "test")
        assert invalid.error_code == "MUTHOSMS_INVALID_RESPONSE"
        assert "SUPER_SECRET" not in str(invalid.__dict__)

    @override_settings(MUTHOSMS_API_URL="", SMS_BACKEND="muthosms")
    def test_missing_configuration_does_not_call_provider(self):
        with patch("apps.common.notifications.muthosms.requests.get") as get:
            result = MuthoSMSProvider().send_sms("01712345678", "test")
        assert not result.success
        assert result.error_code == "MUTHOSMS_NOT_CONFIGURED"
        get.assert_not_called()

    @override_settings(MUTHOSMS_API_URL=SECRET_URL, SMS_BACKEND="muthosms")
    def test_invalid_phone_does_not_call_provider(self):
        with patch("apps.common.notifications.muthosms.requests.get") as get:
            result = MuthoSMSProvider().send_sms("12345", "test")
        assert not result.success
        assert result.error_code == "INVALID_PHONE_NUMBER"
        get.assert_not_called()

    @override_settings(MUTHOSMS_API_URL=SECRET_URL, SMS_BACKEND="muthosms")
    def test_factory_selects_muthosms(self):
        assert isinstance(get_sms_provider(), MuthoSMSProvider)

    @override_settings(MUTHOSMS_API_URL=SECRET_URL, SMS_BACKEND="muthosms")
    def test_bulk_sends_each_recipient_with_exact_parameters(self):
        response = Mock()
        response.raise_for_status.return_value = None
        response.json.return_value = {"result": "Success"}
        with patch("apps.common.notifications.muthosms.requests.get", return_value=response) as get:
            results = MuthoSMSProvider().send_bulk_sms(["01712345678", "01812345678"], "hello")
        assert len(results) == 2
        assert all(result.success for result in results)
        assert get.call_count == 2
        tonos = [call.kwargs["params"]["tono"] for call in get.call_args_list]
        assert tonos == ["8801712345678", "8801812345678"]

    @override_settings(SMS_BACKEND="console")
    def test_factory_selects_console_mock(self):
        assert isinstance(get_sms_provider(), MockSMSProvider)


class TestBulkSMSBDProvider:
    API_URL = "https://bulksmsbd.net/api/smsapi"
    SENDER_ID = "8809617645496"

    @override_settings(
        SMS_BACKEND="bulksmsbd",
        BULKSMSBD_API_KEY="test-api-key",
        BULKSMSBD_SENDER_ID=SENDER_ID,
        BULKSMSBD_API_URL=API_URL,
    )
    def test_success_request_parameters_and_sender_id(self):
        response = Mock()
        response.raise_for_status.return_value = None
        response.json.return_value = {
            "response_code": 202,
            "message_id": 59432678,
            "success_message": "SMS Submitted Successfully",
            "error_message": "",
        }
        with patch(
            "apps.common.notifications.bulksmsbd.requests.post", return_value=response
        ) as post:
            result = BulkSMSBDProvider().send_sms(
                "01712345678",
                "Your Amar School OTP is 123456",
                sender_id="tenant-code",
            )

        assert result.success
        assert result.status == "QUEUED"
        assert result.provider == "bulksmsbd"
        assert result.message_id == "59432678"
        args, kwargs = post.call_args
        assert args[0] == self.API_URL
        assert kwargs["data"] == {
            "api_key": "test-api-key",
            "type": "text",
            "number": "8801712345678",
            "senderid": self.SENDER_ID,
            "message": "Your Amar School OTP is 123456",
        }
        assert kwargs["timeout"] == 10

    @override_settings(
        SMS_BACKEND="bulksmsbd",
        BULKSMSBD_API_KEY="test-api-key",
        BULKSMSBD_SENDER_ID=SENDER_ID,
        BULKSMSBD_API_URL=API_URL,
    )
    def test_error_codes_are_normalized(self):
        cases = [
            (1007, "FAILED", "BULKSMSBD_1007"),
            (1002, "FAILED", "BULKSMSBD_1002"),
            (1012, "REJECTED", "BULKSMSBD_1012"),
            (1032, "FAILED", "BULKSMSBD_1032"),
        ]
        for code, expected_status, expected_error in cases:
            response = Mock()
            response.raise_for_status.return_value = None
            response.json.return_value = {
                "response_code": code,
                "error_message": "provider detail that must not leak",
            }
            with patch("apps.common.notifications.bulksmsbd.requests.post", return_value=response):
                result = BulkSMSBDProvider().send_sms("01712345678", "test")
            assert not result.success
            assert result.status == expected_status
            assert result.error_code == expected_error
            assert "provider detail" not in str(result.__dict__)
            assert "test-api-key" not in str(result.__dict__)

    @override_settings(
        SMS_BACKEND="bulksmsbd",
        BULKSMSBD_API_KEY="test-api-key",
        BULKSMSBD_SENDER_ID=SENDER_ID,
        BULKSMSBD_API_URL=API_URL,
    )
    def test_timeout_http_error_and_invalid_json_are_safe(self):
        with patch(
            "apps.common.notifications.bulksmsbd.requests.post",
            side_effect=requests.Timeout("secret-timeout-url"),
        ):
            timeout = BulkSMSBDProvider().send_sms("01712345678", "test")
        assert timeout.error_code == "BULKSMSBD_TIMEOUT"
        assert "secret-timeout-url" not in str(timeout.__dict__)

        response = Mock()
        response.raise_for_status.side_effect = requests.HTTPError("secret-http-url")
        with patch("apps.common.notifications.bulksmsbd.requests.post", return_value=response):
            http_error = BulkSMSBDProvider().send_sms("01712345678", "test")
        assert http_error.error_code == "BULKSMSBD_HTTP_ERROR"
        assert "secret-http-url" not in str(http_error.__dict__)

        response = Mock()
        response.raise_for_status.return_value = None
        response.json.side_effect = ValueError("secret-json-body")
        with patch("apps.common.notifications.bulksmsbd.requests.post", return_value=response):
            invalid = BulkSMSBDProvider().send_sms("01712345678", "test")
        assert invalid.error_code == "BULKSMSBD_INVALID_RESPONSE"
        assert "secret-json-body" not in str(invalid.__dict__)

    @override_settings(
        SMS_BACKEND="bulksmsbd",
        BULKSMSBD_API_KEY="",
        BULKSMSBD_SENDER_ID="",
        BULKSMSBD_API_URL=API_URL,
    )
    def test_missing_configuration_does_not_call_provider(self):
        with patch("apps.common.notifications.bulksmsbd.requests.post") as post:
            result = BulkSMSBDProvider().send_sms("01712345678", "test")
        assert not result.success
        assert result.error_code == "BULKSMSBD_NOT_CONFIGURED"
        post.assert_not_called()

    @override_settings(
        SMS_BACKEND="bulksmsbd",
        BULKSMSBD_API_KEY="test-api-key",
        BULKSMSBD_SENDER_ID=SENDER_ID,
        BULKSMSBD_API_URL=API_URL,
    )
    def test_invalid_phone_does_not_call_provider(self):
        with patch("apps.common.notifications.bulksmsbd.requests.post") as post:
            result = BulkSMSBDProvider().send_sms("12345", "test")
        assert not result.success
        assert result.error_code == "INVALID_PHONE_NUMBER"
        post.assert_not_called()

    @override_settings(
        SMS_BACKEND="bulksmsbd",
        BULKSMSBD_API_KEY="test-api-key",
        BULKSMSBD_SENDER_ID=SENDER_ID,
        BULKSMSBD_API_URL=API_URL,
    )
    def test_factory_selects_bulksmsbd(self):
        assert isinstance(get_sms_provider(), BulkSMSBDProvider)

    @override_settings(
        SMS_BACKEND="bulksmsbd",
        BULKSMSBD_API_KEY="test-api-key",
        BULKSMSBD_SENDER_ID=SENDER_ID,
        BULKSMSBD_API_URL=API_URL,
    )
    def test_bulk_sends_each_recipient_with_exact_parameters(self):
        response = Mock()
        response.raise_for_status.return_value = None
        response.json.return_value = {
            "response_code": 202,
            "message_id": 123,
            "success_message": "SMS Submitted Successfully",
        }
        with patch(
            "apps.common.notifications.bulksmsbd.requests.post", return_value=response
        ) as post:
            results = BulkSMSBDProvider().send_bulk_sms(["01712345678", "01812345678"], "hello")
        assert len(results) == 2
        assert all(result.success for result in results)
        assert post.call_count == 2
        numbers = [call.kwargs["data"]["number"] for call in post.call_args_list]
        assert numbers == ["8801712345678", "8801812345678"]


class TestBrevoEmailProvider:
    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        DEFAULT_FROM_EMAIL="noreply@oceanedgetech.com",
    )
    def test_email_is_sent_and_uses_default_sender(self):
        mail.outbox = []
        result = SMTPEmailProvider().send_email(
            "guardian@example.com", "Result", "Result body", html_body="<p>Result</p>"
        )
        assert result.success
        assert result.status == "DELIVERED"
        assert len(mail.outbox) == 1
        assert mail.outbox[0].from_email == "noreply@oceanedgetech.com"
        assert mail.outbox[0].to == ["guardian@example.com"]

    @override_settings(
        EMAIL_HOST="smtp-relay.brevo.com",
        EMAIL_PORT=587,
        EMAIL_USE_TLS=True,
        EMAIL_HOST_USER="smtp-login",
        EMAIL_HOST_PASSWORD="smtp-secret",
        EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend",
    )
    def test_brevo_connection_configuration(self):
        connection = get_connection()
        assert connection.host == "smtp-relay.brevo.com"
        assert connection.port == 587
        assert connection.use_tls is True
        assert connection.username == "smtp-login"

    @pytest.mark.django_db
    @override_settings(
        EMAIL_BACKEND_TYPE="smtp",
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        DEFAULT_FROM_EMAIL="noreply@oceanedgetech.com",
    )
    def test_smtp_delivery_through_m4_delivery_record(self):
        mail.outbox = []
        delivery = NotificationDelivery.all_objects.create(
            channel=NotificationChannel.EMAIL,
            recipient_target="guardian@example.com",
            title="Result",
            body="Result body",
            status=DeliveryStatus.PENDING,
        )
        dispatch_email_task(str(delivery.id), None)
        delivery.refresh_from_db()
        assert delivery.status == DeliveryStatus.DELIVERED
        assert len(mail.outbox) == 1

    @override_settings(EMAIL_BACKEND_TYPE="smtp")
    def test_factory_selects_smtp(self):
        assert isinstance(get_email_provider(), SMTPEmailProvider)

    @override_settings(EMAIL_BACKEND_TYPE="locmem")
    def test_factory_keeps_mock_for_tests(self):
        assert isinstance(get_email_provider(), MockEmailProvider)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        DEFAULT_FROM_EMAIL="noreply@oceanedgetech.com",
    )
    def test_smtp_failure_redacts_exception_text(self):
        with patch(
            "apps.common.notifications.smtp.EmailMultiAlternatives.send",
            side_effect=Exception("smtp-secret-url-and-password"),
        ):
            result = SMTPEmailProvider().send_email("guardian@example.com", "S", "B")
        assert not result.success
        assert result.error_code == "EMAIL_SEND_FAILED"
        assert "smtp-secret" not in str(result.__dict__)
