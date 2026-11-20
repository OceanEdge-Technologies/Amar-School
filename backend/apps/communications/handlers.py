"""Outbox handlers for result publication communications (OCE-55)."""

from apps.common.outbox.dispatcher import register_outbox_handler
from apps.exams.models import Exam

from .services import CommunicationService


@register_outbox_handler("result.published")
def handle_result_published(message):
    """Consume the post-publication outbox event and dispatch result SMS/email."""
    exam_id = (message.payload or {}).get("exam_id")
    if not exam_id:
        return
    exam = Exam.all_objects.filter(id=exam_id, institution_id=message.institution_id).first()
    if exam:
        CommunicationService.dispatch_result(exam)
