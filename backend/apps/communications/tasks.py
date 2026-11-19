"""Celery tasks for guardian communication schedules (OCE-55)."""

from __future__ import annotations

import datetime

from celery import shared_task
from django.utils import timezone

from apps.institutions.models import Institution, InstitutionStatus

from .services import CommunicationService


@shared_task
def evaluate_absence_sms():
    """Evaluate both approved absence schedule modes; idempotency prevents duplicates."""
    now = timezone.localtime()
    sent = 0
    for institution in Institution.objects.filter(status=InstitutionStatus.ACTIVE):
        try:
            if CommunicationService.absence_is_due(institution, now):
                sent += CommunicationService.dispatch_absence(institution, now.date())
        except Exception:
            continue
    return sent


@shared_task
def send_monthly_attendance_sms():
    """Send the previous month's report on the approved 1st/09:00 schedule."""
    now = timezone.localtime()
    previous_month = (now.replace(day=1) - datetime.timedelta(days=1)).strftime("%Y-%m")
    sent = 0
    for institution in Institution.objects.filter(status=InstitutionStatus.ACTIVE):
        try:
            sent += CommunicationService.dispatch_monthly(institution, previous_month)
        except Exception:
            continue
    return sent
