"""Shared safe deletion helper for test/inactive users with protected academic relations."""

from __future__ import annotations

from django.db import transaction
from django.db.models import Q

from apps.academic.models import Enrollment
from apps.attendance.models import AttendanceEvent, AttendanceRecord
from apps.documents.models import StudentDocument
from apps.exams.models import Exam, ExamApproval, ExamMark
from apps.feedback.models import ClassQualityObservation, TeacherFeedback
from apps.leaves.models import LeaveApplication, LeaveDecision, LeaveRecipient
from apps.notes.models import Note
from apps.students.models import StudentProfile
from apps.timetables.models import TimetableAssignment
from apps.users.models import InstitutionMembership, User


def force_delete_user_records(user_ids) -> int:
    """Delete protected dependent records for selected users, then delete users."""
    ids = list(user_ids)
    if not ids:
        return 0

    with transaction.atomic():
        from apps.academic.models import ClassSubjectTeacher

        memberships = list(
            InstitutionMembership.all_objects.filter(user_id__in=ids).values_list("id", flat=True)
        )
        student_profiles = list(
            StudentProfile.all_objects.filter(user_id__in=ids).values_list("id", flat=True)
        )
        enrollments = list(
            Enrollment.all_objects.filter(student_id__in=ids).values_list("id", flat=True)
        )

        # Exams & marks
        exam_ids = list(
            Exam.all_objects.filter(created_by_membership_id__in=memberships).values_list(
                "id", flat=True
            )
        )
        mark_ids = list(
            ExamMark.all_objects.filter(
                Q(exam_id__in=exam_ids)
                | Q(enrollment_id__in=enrollments)
                | Q(entered_by_membership_id__in=memberships)
            ).values_list("id", flat=True)
        )
        ExamApproval.all_objects.filter(
            Q(exam_id__in=exam_ids) | Q(decided_by_membership_id__in=memberships)
        ).delete()
        ExamMark.all_objects.filter(id__in=mark_ids).delete()
        Exam.all_objects.filter(id__in=exam_ids).delete()

        # Attendance
        attendance_ids = list(
            AttendanceRecord.all_objects.filter(
                Q(enrollment_id__in=enrollments) | Q(recorded_by_membership_id__in=memberships)
            ).values_list("id", flat=True)
        )
        AttendanceEvent.all_objects.filter(attendance_record_id__in=attendance_ids).delete()
        AttendanceRecord.all_objects.filter(id__in=attendance_ids).delete()

        # Leaves
        leave_app_ids = list(
            LeaveApplication.all_objects.filter(
                Q(applicant_membership_id__in=memberships)
                | Q(student_profile_id__in=student_profiles)
            ).values_list("id", flat=True)
        )
        LeaveDecision.all_objects.filter(
            Q(leave_application_id__in=leave_app_ids) | Q(decided_by_membership_id__in=memberships)
        ).delete()
        LeaveRecipient.all_objects.filter(
            Q(leave_application_id__in=leave_app_ids) | Q(teacher_membership_id__in=memberships)
        ).delete()
        LeaveApplication.all_objects.filter(id__in=leave_app_ids).delete()

        # Notes, documents, feedback, timetables, enrollments
        Note.all_objects.filter(created_by_membership_id__in=memberships).delete()
        StudentDocument.all_objects.filter(
            Q(student_id__in=student_profiles) | Q(uploaded_by_membership_id__in=memberships)
        ).delete()
        TeacherFeedback.all_objects.filter(
            Q(student_profile_id__in=student_profiles) | Q(teacher_membership_id__in=memberships)
        ).delete()
        ClassQualityObservation.all_objects.filter(
            Q(teacher_membership_id__in=memberships) | Q(reviewer_membership_id__in=memberships)
        ).delete()
        TimetableAssignment.all_objects.filter(teacher_membership_id__in=memberships).delete()
        ClassSubjectTeacher.all_objects.filter(teacher_membership_id__in=memberships).delete()
        Enrollment.all_objects.filter(id__in=enrollments).delete()

        deleted_count, _ = User.objects.filter(id__in=ids).delete()
        return deleted_count
