"""Brevo/SMTP email provider using Django's built-in email backend."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.core.mail import EmailMultiAlternatives

from .interface import BaseEmailProvider, EmailDeliveryResult


class SMTPEmailProvider(BaseEmailProvider):
    """Provider adapter for Django's SMTP backend (Brevo-compatible)."""

    def send_email(
        self,
        to_email: str,
        subject: str,
        body: str,
        html_body: str | None = None,
        institution_id: int | None = None,
        metadata: dict | None = None,
    ) -> EmailDeliveryResult:
        message_id = f"smtp_email_{uuid.uuid4().hex[:12]}"
        try:
            message = EmailMultiAlternatives(
                subject=subject,
                body=body,
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", None),
                to=[to_email],
            )
            if html_body:
                message.attach_alternative(html_body, "text/html")
            sent = message.send(fail_silently=False)
        except Exception:
            # Never expose SMTP credentials, host details or exception text.
            return EmailDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="smtp",
                error_code="EMAIL_SEND_FAILED",
                error_message="Email delivery failed.",
            )

        if not sent:
            return EmailDeliveryResult(
                success=False,
                message_id=message_id,
                status="FAILED",
                provider="smtp",
                error_code="EMAIL_NOT_SENT",
                error_message="Email was not accepted by the SMTP server.",
            )

        return EmailDeliveryResult(
            success=True,
            message_id=message_id,
            status="DELIVERED",
            provider="smtp",
        )
