"""Admin registrations for platform operators.

Only models that are safe to inspect/edit from Django admin are listed here.
"""

from django.contrib import admin

from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Holiday, Section, Subject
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
from apps.users.models import (
    AuthSession,
    Guardian,
    InstitutionMembership,
    OTPChallenge,
    StudentGuardian,
    User,
)


class AmarUserAdmin(admin.ModelAdmin):
    list_display = ("phone_number", "name", "status", "is_staff", "is_superuser", "created_at")
    list_filter = ("status", "is_staff", "is_superuser")
    search_fields = ("phone_number", "name")
    readonly_fields = ("password", "last_login", "created_at", "updated_at")
    ordering = ("phone_number",)


class InstitutionAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "institution_type", "status", "created_at")
    list_filter = ("institution_type", "status")
    search_fields = ("name", "code")


class MembershipAdmin(admin.ModelAdmin):
    list_display = ("user", "institution", "role", "status", "is_primary", "joined_at")
    list_filter = ("role", "status", "institution")
    search_fields = ("user__phone_number", "user__name", "institution__name")


class StudentAdmin(admin.ModelAdmin):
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


class ExamMarkAdmin(admin.ModelAdmin):
    list_display = ("exam", "enrollment", "marks_obtained", "percentage", "entry_status")
    list_filter = ("exam", "entry_status")
    search_fields = ("enrollment__student__name_en", "enrollment__student__student_id")


admin.site.register(User, AmarUserAdmin)
admin.site.register(Institution, InstitutionAdmin)
admin.site.register(InstitutionMembership, MembershipAdmin)
admin.site.register(StudentProfile, StudentAdmin)
admin.site.register(TeacherProfile)
admin.site.register(TeacherSubjectAssignment)
admin.site.register(Guardian)
admin.site.register(StudentGuardian)
admin.site.register(AuthSession)
admin.site.register(OTPChallenge)
admin.site.register(AcademicYear)
admin.site.register(AcademicClass)
admin.site.register(Section)
admin.site.register(Subject)
admin.site.register(Enrollment)
admin.site.register(Holiday)
admin.site.register(AttendancePeriod)
admin.site.register(AttendanceRecord)
admin.site.register(AttendanceEvent)
admin.site.register(ExamType)
admin.site.register(Exam)
admin.site.register(ExamMark, ExamMarkAdmin)
admin.site.register(ExamApproval)
admin.site.register(LeaveApplication)
admin.site.register(LeaveRecipient)
admin.site.register(LeaveDecision)
admin.site.register(Note)
admin.site.register(StudentDocument)
admin.site.register(TeacherFeedback)
admin.site.register(ClassQualityObservation)
admin.site.register(Plan)
admin.site.register(Entitlement)
admin.site.register(PlanEntitlement)
admin.site.register(InstitutionPlanAssignment)
admin.site.register(PaymentTransaction, PaymentAdmin)
