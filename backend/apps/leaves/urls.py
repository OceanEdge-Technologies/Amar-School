"""URL routes for leave workflows (OCE-46 / M5.10)."""

from django.urls import path

from .views import (
    LeaveApproveView,
    LeaveDetailView,
    LeaveHistoryView,
    LeaveListCreateView,
    LeaveRejectView,
    LeaveWithdrawView,
)

app_name = "leaves"

urlpatterns = [
    path("leave-applications/", LeaveListCreateView.as_view(), name="leave-list-create"),
    path("leave-applications/<uuid:id>/", LeaveDetailView.as_view(), name="leave-detail"),
    path("leave-applications/<uuid:id>/approve/", LeaveApproveView.as_view(), name="leave-approve"),
    path("leave-applications/<uuid:id>/reject/", LeaveRejectView.as_view(), name="leave-reject"),
    path(
        "leave-applications/<uuid:id>/withdraw/", LeaveWithdrawView.as_view(), name="leave-withdraw"
    ),
    path("leave-applications/<uuid:id>/history/", LeaveHistoryView.as_view(), name="leave-history"),
    path(
        "institutions/<str:institution_id>/leave-applications/",
        LeaveListCreateView.as_view(),
        name="inst-leave-list-create",
    ),
    path(
        "institutions/<str:institution_id>/leave-applications/<uuid:id>/",
        LeaveDetailView.as_view(),
        name="inst-leave-detail",
    ),
    path(
        "institutions/<str:institution_id>/leave-applications/<uuid:id>/approve/",
        LeaveApproveView.as_view(),
        name="inst-leave-approve",
    ),
    path(
        "institutions/<str:institution_id>/leave-applications/<uuid:id>/reject/",
        LeaveRejectView.as_view(),
        name="inst-leave-reject",
    ),
    path(
        "institutions/<str:institution_id>/leave-applications/<uuid:id>/withdraw/",
        LeaveWithdrawView.as_view(),
        name="inst-leave-withdraw",
    ),
]
