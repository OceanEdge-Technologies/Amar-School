"""URL routes for Academic Structure entities (OCE-37)."""

from django.urls import path

from .views import (
    AcademicClassArchiveView,
    AcademicClassDetailView,
    AcademicClassListCreateView,
    AcademicYearActivateView,
    AcademicYearArchiveView,
    AcademicYearDetailView,
    AcademicYearListCreateView,
    ClassSubjectDeactivateView,
    ClassSubjectDetailView,
    ClassSubjectListCreateView,
    ClassSubjectTeacherDetailView,
    ClassSubjectTeacherListCreateView,
    ClassSubjectTimetableEntriesView,
    EnrollmentBulkPromoteView,
    EnrollmentDetailView,
    EnrollmentListCreateView,
    EnrollmentPromoteView,
    EnrollmentWithdrawView,
    HolidayDetailView,
    HolidayListCreateView,
    SubjectDeactivateView,
    SubjectDetailView,
    SubjectListCreateView,
)

app_name = "academic"

urlpatterns = [
    # Academic Years (Header or URL scoped)
    path("academic-years/", AcademicYearListCreateView.as_view(), name="academic-year-list-create"),
    path(
        "academic-years/<uuid:id>/", AcademicYearDetailView.as_view(), name="academic-year-detail"
    ),
    path(
        "academic-years/<uuid:id>/activate/",
        AcademicYearActivateView.as_view(),
        name="academic-year-activate",
    ),
    path(
        "academic-years/<uuid:id>/archive/",
        AcademicYearArchiveView.as_view(),
        name="academic-year-archive",
    ),
    path(
        "institutions/<str:institution_id>/academic-years/",
        AcademicYearListCreateView.as_view(),
        name="inst-academic-year-list-create",
    ),
    path(
        "institutions/<str:institution_id>/academic-years/<uuid:id>/",
        AcademicYearDetailView.as_view(),
        name="inst-academic-year-detail",
    ),
    path(
        "institutions/<str:institution_id>/academic-years/<uuid:id>/activate/",
        AcademicYearActivateView.as_view(),
        name="inst-academic-year-activate",
    ),
    path(
        "institutions/<str:institution_id>/academic-years/<uuid:id>/archive/",
        AcademicYearArchiveView.as_view(),
        name="inst-academic-year-archive",
    ),
    # Classes / Coaching Batches
    path("classes/", AcademicClassListCreateView.as_view(), name="class-list-create"),
    path("classes/<uuid:id>/", AcademicClassDetailView.as_view(), name="class-detail"),
    path("classes/<uuid:id>/archive/", AcademicClassArchiveView.as_view(), name="class-archive"),
    path(
        "institutions/<str:institution_id>/classes/",
        AcademicClassListCreateView.as_view(),
        name="inst-class-list-create",
    ),
    path(
        "institutions/<str:institution_id>/classes/<uuid:id>/",
        AcademicClassDetailView.as_view(),
        name="inst-class-detail",
    ),
    path(
        "institutions/<str:institution_id>/classes/<uuid:id>/archive/",
        AcademicClassArchiveView.as_view(),
        name="inst-class-archive",
    ),
    # Holidays
    path("holidays/", HolidayListCreateView.as_view(), name="holiday-list-create"),
    path("holidays/<uuid:id>/", HolidayDetailView.as_view(), name="holiday-detail"),
    path(
        "institutions/<str:institution_id>/holidays/",
        HolidayListCreateView.as_view(),
        name="inst-holiday-list-create",
    ),
    path(
        "institutions/<str:institution_id>/holidays/<uuid:id>/",
        HolidayDetailView.as_view(),
        name="inst-holiday-detail",
    ),
    # Enrollments & Promotions
    path("enrollments/", EnrollmentListCreateView.as_view(), name="enrollment-list-create"),
    path(
        "enrollments/bulk-promote/",
        EnrollmentBulkPromoteView.as_view(),
        name="enrollment-bulk-promote",
    ),
    path("enrollments/<uuid:id>/", EnrollmentDetailView.as_view(), name="enrollment-detail"),
    path(
        "enrollments/<uuid:id>/promote/", EnrollmentPromoteView.as_view(), name="enrollment-promote"
    ),
    path(
        "enrollments/<uuid:id>/withdraw/",
        EnrollmentWithdrawView.as_view(),
        name="enrollment-withdraw",
    ),
    path(
        "institutions/<str:institution_id>/enrollments/",
        EnrollmentListCreateView.as_view(),
        name="inst-enrollment-list-create",
    ),
    path(
        "institutions/<str:institution_id>/enrollments/bulk-promote/",
        EnrollmentBulkPromoteView.as_view(),
        name="inst-enrollment-bulk-promote",
    ),
    path(
        "institutions/<str:institution_id>/enrollments/<uuid:id>/",
        EnrollmentDetailView.as_view(),
        name="inst-enrollment-detail",
    ),
    path(
        "institutions/<str:institution_id>/enrollments/<uuid:id>/promote/",
        EnrollmentPromoteView.as_view(),
        name="inst-enrollment-promote",
    ),
    path(
        "institutions/<str:institution_id>/enrollments/<uuid:id>/withdraw/",
        EnrollmentWithdrawView.as_view(),
        name="inst-enrollment-withdraw",
    ),
    # Subjects (OCE-39 / D53)
    path("subjects/", SubjectListCreateView.as_view(), name="subject-list-create"),
    path("subjects/<uuid:id>/", SubjectDetailView.as_view(), name="subject-detail"),
    path(
        "subjects/<uuid:id>/deactivate/",
        SubjectDeactivateView.as_view(),
        name="subject-deactivate",
    ),
    path(
        "institutions/<str:institution_id>/subjects/",
        SubjectListCreateView.as_view(),
        name="inst-subject-list-create",
    ),
    path(
        "institutions/<str:institution_id>/subjects/<uuid:id>/",
        SubjectDetailView.as_view(),
        name="inst-subject-detail",
    ),
    path(
        "institutions/<str:institution_id>/subjects/<uuid:id>/deactivate/",
        SubjectDeactivateView.as_view(),
        name="inst-subject-deactivate",
    ),
    # Class-subject curriculum links (D78 / OCE-148)
    path("class-subjects/", ClassSubjectListCreateView.as_view(), name="class-subject-list-create"),
    path(
        "class-subjects/<uuid:id>/",
        ClassSubjectDetailView.as_view(),
        name="class-subject-detail",
    ),
    path(
        "class-subjects/<uuid:id>/deactivate/",
        ClassSubjectDeactivateView.as_view(),
        name="class-subject-deactivate",
    ),
    path(
        "class-subjects/<uuid:id>/timetable-entries/",
        ClassSubjectTimetableEntriesView.as_view(),
        name="class-subject-timetable-entries",
    ),
    path(
        "class-subjects/<uuid:id>/teachers/",
        ClassSubjectTeacherListCreateView.as_view(),
        name="class-subject-teacher-list-create",
    ),
    path(
        "class-subjects/<uuid:id>/teachers/<int:membership_id>/",
        ClassSubjectTeacherDetailView.as_view(),
        name="class-subject-teacher-detail",
    ),
    path(
        "institutions/<str:institution_id>/class-subjects/",
        ClassSubjectListCreateView.as_view(),
        name="inst-class-subject-list-create",
    ),
    path(
        "institutions/<str:institution_id>/class-subjects/<uuid:id>/",
        ClassSubjectDetailView.as_view(),
        name="inst-class-subject-detail",
    ),
    path(
        "institutions/<str:institution_id>/class-subjects/<uuid:id>/deactivate/",
        ClassSubjectDeactivateView.as_view(),
        name="inst-class-subject-deactivate",
    ),
    path(
        "institutions/<str:institution_id>/class-subjects/<uuid:id>/teachers/",
        ClassSubjectTeacherListCreateView.as_view(),
        name="inst-class-subject-teacher-list-create",
    ),
]
