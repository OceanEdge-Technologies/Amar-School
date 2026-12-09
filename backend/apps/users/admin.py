"""Admin registrations for platform operators.

Only models that are safe to inspect/edit from Django admin are listed here.
"""

from django.contrib import admin, messages
from django.db import transaction
from django.db.models import Q

from apps.academic.models import (
    AcademicClass,
    AcademicYear,
    ClassSubject,
    ClassSubjectTeacher,
    Enrollment,
    Holiday,
    Section,
    Subject,
)
from apps.attendance.models import AttendanceEvent, AttendancePeriod, AttendanceRecord
from apps.documents.models import StudentDocument
from apps.exams.models import Exam, ExamApproval, ExamMark, ExamType
from apps.feedback.models import ClassQualityObservation, TeacherFeedback
from apps.institutions.models import Institution
from apps.leaves.models import LeaveApplication, LeaveDecision, LeaveRecipient
from apps.notes.models import Note
from apps.students.models import StudentProfile
from apps.subscriptions.models import (
    Entitlement,
    InstitutionPlanAssignment,
    PaymentTransaction,
    Plan,
    PlanEntitlement,
)
from apps.teachers.models import TeacherProfile, TeacherSubjectAssignment
from apps.timetables.models import TimetableAssignment
from apps.users.models import (
    AuthSession,
    Guardian,
    InstitutionMembership,
    OTPChallenge,
    StudentGuardian,
    User,
)


class TenantAdminMixin:
    """Use ``all_objects`` inside Django Admin so tenant-scoped rows are visible and editable."""

    def get_queryset(self, request):
        manager = getattr(self.model, "all_objects", None) or self.model._default_manager
        qs = manager.get_queryset()
        ordering = self.get_ordering(request)
        if ordering:
            qs = qs.order_by(*ordering)
        return qs

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        related_model = db_field.remote_field.model
        if hasattr(related_model, "all_objects") and "queryset" not in kwargs:
            kwargs["queryset"] = related_model.all_objects.all()
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


class TenantModelAdmin(TenantAdminMixin, admin.ModelAdmin):
    """Default ModelAdmin for tenant-scoped models."""


def force_delete_user_records(user_ids) -> int:
    """Delete protected dependent records for selected test/inactive users, then delete users."""
    with transaction.atomic():
        memberships = list(
            InstitutionMembership.all_objects.filter(user_id__in=user_ids).values_list(
                "id", flat=True
            )
        )
        student_profiles = list(
            StudentProfile.all_objects.filter(user_id__in=user_ids).values_list("id", flat=True)
        )
        enrollments = list(
            Enrollment.all_objects.filter(student_id__in=user_ids).values_list("id", flat=True)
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

        deleted_count, _ = User.objects.filter(id__in=user_ids).delete()
        return deleted_count


class AmarUserAdmin(admin.ModelAdmin):
    list_display = ("phone_number", "name", "status", "is_staff", "is_superuser", "created_at")
    list_filter = ("status", "is_staff", "is_superuser")
    search_fields = ("phone_number", "name")
    readonly_fields = ("password", "last_login", "created_at", "updated_at")
    ordering = ("phone_number",)
    actions = ("force_delete_users",)

    @admin.action(description="Force delete selected users (including protected records)")
    def force_delete_users(self, request, queryset):
        if queryset.filter(id=request.user.id).exists():
            self.message_user(
                request,
                "Cannot delete your currently logged-in superuser account.",
                level=messages.ERROR,
            )
            queryset = queryset.exclude(id=request.user.id)
        user_ids = list(queryset.values_list("id", flat=True))
        if not user_ids:
            return
        force_delete_user_records(user_ids)
        self.message_user(
            request,
            f"Deleted {len(user_ids)} user(s) and their protected records.",
            level=messages.SUCCESS,
        )


class InstitutionAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "institution_type", "status", "created_at")
    list_filter = ("institution_type", "status")
    search_fields = ("name", "code")


class MembershipAdmin(TenantAdminMixin, admin.ModelAdmin):
    list_display = ("user", "institution", "role", "status", "is_primary", "joined_at")
    list_filter = ("role", "status", "institution")
    search_fields = ("user__phone_number", "user__name", "institution__name")


class StudentAdmin(TenantAdminMixin, admin.ModelAdmin):
    list_display = ("student_id", "name_en", "name_bn", "institution", "status")
    list_filter = ("status", "institution")
    search_fields = ("student_id", "name_en", "name_bn", "user__phone_number")


class PaymentAdmin(admin.ModelAdmin):
    list_display = (
        "provider_reference",
        "institution",
        "plan",
        "amount",
        "currency_code",
        "status",
        "created_at",
    )
    list_filter = ("status", "provider")
    search_fields = ("provider_reference", "institution__name")
    readonly_fields = ("callback_payload", "created_at", "updated_at")


class ExamMarkAdmin(TenantAdminMixin, admin.ModelAdmin):
    list_display = ("exam", "enrollment", "marks_obtained", "percentage", "entry_status")
    list_filter = ("exam", "entry_status")
    search_fields = ("enrollment__student__name_en", "enrollment__student__student_id")


admin.site.register(User, AmarUserAdmin)
admin.site.register(Institution, InstitutionAdmin)
admin.site.register(InstitutionMembership, MembershipAdmin)
admin.site.register(StudentProfile, StudentAdmin)
admin.site.register(TeacherProfile, TenantModelAdmin)
admin.site.register(TeacherSubjectAssignment, TenantModelAdmin)
admin.site.register(Guardian, TenantModelAdmin)
admin.site.register(StudentGuardian, TenantModelAdmin)
admin.site.register(AuthSession)
admin.site.register(OTPChallenge)
admin.site.register(AcademicYear, TenantModelAdmin)
admin.site.register(AcademicClass, TenantModelAdmin)
admin.site.register(ClassSubject, TenantModelAdmin)
admin.site.register(ClassSubjectTeacher, TenantModelAdmin)
admin.site.register(Section, TenantModelAdmin)
admin.site.register(Subject, TenantModelAdmin)
admin.site.register(Enrollment, TenantModelAdmin)
admin.site.register(Holiday, TenantModelAdmin)
admin.site.register(AttendancePeriod, TenantModelAdmin)
admin.site.register(AttendanceRecord, TenantModelAdmin)
admin.site.register(AttendanceEvent, TenantModelAdmin)
admin.site.register(ExamType, TenantModelAdmin)
admin.site.register(Exam, TenantModelAdmin)
admin.site.register(ExamMark, ExamMarkAdmin)
admin.site.register(ExamApproval, TenantModelAdmin)
admin.site.register(LeaveApplication, TenantModelAdmin)
admin.site.register(LeaveRecipient, TenantModelAdmin)
admin.site.register(LeaveDecision, TenantModelAdmin)
admin.site.register(Note, TenantModelAdmin)
admin.site.register(StudentDocument, TenantModelAdmin)
admin.site.register(TeacherFeedback, TenantModelAdmin)
admin.site.register(ClassQualityObservation, TenantModelAdmin)
admin.site.register(TimetableAssignment, TenantModelAdmin)
admin.site.register(Plan)
admin.site.register(Entitlement)
admin.site.register(PlanEntitlement)
admin.site.register(InstitutionPlanAssignment)
admin.site.register(PaymentTransaction, PaymentAdmin)
