"""Release One audit event catalogue (OCE-56 / M5.20).

This module is documentation-as-code for the approved audit-history workflows.
It does not replace ``record_audit_event`` or introduce a second audit store.

The catalogue is intentionally explicit: every persisted action code must appear
here, and every catalogue entry must be referenced by at least one test. The
authoritative payload contract remains ``apps.common.audit.services``.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class AuditEventDefinition:
    """A single auditable action in the Release One event catalogue."""

    module: str
    action: str
    entity_type: str
    description: str
    sensitive: bool = False


def _events(
    module: str,
    items: tuple[
        tuple[str, str, str] | tuple[str, str, str, bool],
        ...,
    ],
) -> tuple[AuditEventDefinition, ...]:
    definitions = []
    for item in items:
        action, entity, description, *rest = item
        definitions.append(
            AuditEventDefinition(
                module=module,
                action=action,
                entity_type=entity,
                description=description,
                sensitive=bool(rest[0]) if rest else False,
            )
        )
    return tuple(definitions)


AUDIT_EVENT_CATALOGUE: tuple[AuditEventDefinition, ...] = (
    *_events(
        "identity",
        (
            ("auth.login.success", "user", "Successful authentication"),
            ("auth.login.failed", "user", "Failed authentication attempt"),
            ("auth.account.locked", "user", "Account locked after repeated failures"),
            ("auth.token.refreshed", "user", "Refresh token rotated"),
            ("auth.token.revoked", "user", "Refresh/access token revoked"),
            ("auth.token.replay_detected", "user", "Refresh token replay detected"),
            ("auth.sessions.all_revoked", "user", "All active sessions revoked"),
            ("authz.permission_denied", "membership", "Permission denial"),
            ("otp.requested", "otp_challenge", "OTP requested"),
            ("otp.verified", "otp_challenge", "OTP verified"),
            ("otp.failed", "otp_challenge", "OTP verification failed"),
            ("user.registered", "user", "User registered"),
            ("user.pin_changed", "user", "PIN changed"),
            ("user.pin_reset", "user", "PIN reset"),
            ("user.status_changed", "user", "Account status changed"),
            ("membership.created", "membership", "Institution membership created"),
            ("membership.approved", "membership", "Membership approved"),
            ("membership.rejected", "membership", "Membership rejected"),
            ("membership.status_changed", "membership", "Membership status changed"),
        ),
    ),
    *_events(
        "academic",
        (
            ("academic_year.created", "academic_year", "Academic year created"),
            ("academic_year.activated", "academic_year", "Academic year activated"),
            ("academic_year.archived", "academic_year", "Academic year archived"),
            ("academic_class.created", "academic_class", "Class/batch created"),
            ("academic_class.archived", "academic_class", "Class/batch archived"),
            ("holiday.created", "holiday", "Holiday created"),
            ("enrollment.created", "enrollment", "Enrollment created"),
            ("enrollment.promoted", "enrollment", "Student promoted"),
            ("enrollment.withdrawn", "enrollment", "Student withdrawn"),
        ),
    ),
    *_events(
        "students",
        (
            ("student.create", "student_profile", "Student profile created"),
            ("student.update", "student_profile", "Student profile updated"),
            ("student.archive", "student_profile", "Student archived"),
            ("student.imported", "student_import", "Student CSV import"),
            ("guardian.created", "guardian", "Guardian created", True),
            ("guardian.updated", "guardian", "Guardian updated", True),
            ("guardian.deleted", "guardian", "Guardian deleted", True),
            ("student_guardian.linked", "student_guardian", "Guardian linked", True),
            ("student_guardian.unlinked", "student_guardian", "Guardian unlinked", True),
        ),
    ),
    *_events(
        "teachers",
        (
            ("teacher.create", "teacher_profile", "Teacher profile created"),
            ("teacher.update", "teacher_profile", "Teacher profile updated"),
            ("teacher.reactivate", "teacher_profile", "Teacher reactivated"),
            ("teacher.deactivate", "teacher_profile", "Teacher deactivated"),
            ("teacher.imported", "teacher_import", "Teacher CSV import"),
            ("teacher.subject.assign", "teacher_subject_assignment", "Subject assigned"),
            ("teacher.subject.unassign", "teacher_subject_assignment", "Subject unassigned"),
            ("subject.create", "subject", "Subject created"),
            ("subject.update", "subject", "Subject updated"),
            ("subject.deactivate", "subject", "Subject deactivated"),
            ("class_subject.created", "class_subject", "Subject linked to class"),
            ("class_subject.updated", "class_subject", "Class-subject updated"),
            (
                "class_subject.teacher.assigned",
                "class_subject_teacher",
                "Teacher assigned to class-subject",
            ),
            (
                "class_subject.teacher.unassigned",
                "class_subject_teacher",
                "Teacher unassigned from class-subject",
            ),
        ),
    ),
    *_events(
        "attendance",
        (
            ("attendance.bulk_recorded", "attendance", "Bulk attendance recorded"),
            ("attendance.corrected", "attendance_record", "Attendance corrected"),
            ("attendance.period.created", "attendance_period", "Attendance period created"),
            ("attendance.period.updated", "attendance_period", "Attendance period updated"),
            ("attendance.period.deleted", "attendance_period", "Attendance period deleted"),
        ),
    ),
    *_events(
        "exams_results",
        (
            ("exam_type.created", "exam_type", "Exam type created"),
            ("exam_type.updated", "exam_type", "Exam type updated"),
            ("exam.created", "exam", "Exam created"),
            ("exam.updated", "exam", "Exam updated"),
            ("exam.marks_saved", "exam", "Exam marks saved"),
            ("exam.submitted", "exam", "Exam submitted for approval"),
            ("exam.approved", "exam", "Exam approved"),
            ("exam.rejected", "exam", "Exam rejected"),
            ("result.published", "exam", "Results published"),
        ),
    ),
    *_events(
        "leave",
        (
            ("leave.submitted", "leave_application", "Leave submitted"),
            ("leave.approved", "leave_application", "Leave approved"),
            ("leave.rejected", "leave_application", "Leave rejected"),
            ("leave.withdrawn", "leave_application", "Leave withdrawn"),
            # Reserved helper event for an explicit override; current decisions
            # record overrides as leave.approved/leave.rejected + is_override.
            ("leave.student.override", "leave_application", "Leave decision overridden"),
        ),
    ),
    *_events(
        "notes_documents",
        (
            ("note.create", "note", "Class note created"),
            ("note.update", "note", "Class note updated"),
            ("note.archive", "note", "Class note archived"),
            ("student_document.create", "student_document", "Student document uploaded", True),
            ("student_document.update", "student_document", "Student document updated", True),
            ("student_document.delete", "student_document", "Student document deleted", True),
            (
                "student_document.viewed",
                "student_document",
                "Student document metadata viewed or downloaded",
                True,
            ),
            # Reserved helper event retained for compatibility; active deletions
            # use student_document.delete.
            ("student_document.deleted", "student_document", "Student document deleted", True),
            ("file.uploaded", "stored_file", "Private file uploaded", True),
            ("file.download_url_generated", "stored_file", "Private download URL issued", True),
            ("file.deleted", "stored_file", "Private file soft-deleted", True),
            ("file.physically_purged", "stored_file", "Private file purged", True),
        ),
    ),
    *_events(
        "feedback_observations",
        (
            ("feedback.submitted", "teacher_feedback", "Student feedback submitted", True),
            ("feedback.moderated", "teacher_feedback", "Feedback moderated", True),
            ("observation.created", "class_quality_observation", "Observation created", True),
            (
                "observation.responded",
                "class_quality_observation",
                "Observation response added",
                True,
            ),
        ),
    ),
    *_events(
        "timetable",
        (
            ("timetable.created", "timetable_assignment", "Timetable entry created"),
            ("timetable.updated", "timetable_assignment", "Timetable entry updated"),
            ("timetable.deleted", "timetable_assignment", "Timetable entry deleted"),
        ),
    ),
    *_events(
        "subscriptions",
        (
            ("subscription.plan.created", "subscription_plan", "Plan created"),
            ("subscription.plan.updated", "subscription_plan", "Plan updated"),
            ("subscription.entitlement.updated", "plan_entitlement", "Plan entitlement changed"),
            ("subscription.assignment.created", "institution_plan_assignment", "Plan assigned"),
            (
                "subscription.assignment.superseded",
                "institution_plan_assignment",
                "Plan superseded",
            ),
        ),
    ),
    *_events(
        "reports",
        (("report.monthly_viewed", "attendance_report", "Monthly attendance report viewed"),),
    ),
    *_events(
        "communications",
        (
            ("sms.dispatched", "sms_message", "SMS dispatched", True),
            ("sms.failed", "sms_message", "SMS failed", True),
            ("sms.bulk_dispatched", "sms_batch", "Bulk SMS dispatched", True),
            ("notification.device_registered", "device_token", "Push device registered", True),
            ("notification.device_deactivated", "device_token", "Push device deactivated", True),
            ("notification.fan_out_dispatched", "notification_batch", "Notification fan-out", True),
            ("task.dead_letter", "task", "Task moved to dead letter"),
            ("task.retried", "task", "Task retried"),
            (
                "communication.absence.batch_completed",
                "communication_dispatch",
                "Absence SMS batch completed",
            ),
            (
                "communication.monthly_report.batch_completed",
                "communication_dispatch",
                "Monthly report batch completed",
            ),
            (
                "communication.result.batch_completed",
                "communication_dispatch",
                "Result SMS batch completed",
            ),
        ),
    ),
    *_events(
        "ai",
        (
            ("ai.questions.generated", "ai_request", "AI MCQ questions generated"),
            ("ai.short_answers.generated", "ai_request", "AI short answers generated"),
            ("ai.note_analyzed", "ai_request", "AI note analysis completed"),
            ("ai.entitlement_denied", "ai_request", "AI entitlement denied"),
            ("ai.request.failed", "ai_request", "AI request failed"),
        ),
    ),
)

EVENT_ACTIONS: frozenset[str] = frozenset(event.action for event in AUDIT_EVENT_CATALOGUE)
SENSITIVE_EVENT_ACTIONS: frozenset[str] = frozenset(
    event.action for event in AUDIT_EVENT_CATALOGUE if event.sensitive
)
EVENTS_BY_MODULE: dict[str, tuple[AuditEventDefinition, ...]] = {
    module: tuple(event for event in AUDIT_EVENT_CATALOGUE if event.module == module)
    for module in sorted({event.module for event in AUDIT_EVENT_CATALOGUE})
}
