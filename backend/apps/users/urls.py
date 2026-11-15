"""URL routes for users and memberships."""

from django.urls import path

from .views import (
    ChangePinView,
    InstitutionMembershipDetailView,
    InstitutionMembershipListCreateView,
    ResetPinView,
    UserDetailView,
    UserListCreateView,
)

app_name = "users"

urlpatterns = [
    path("users/", UserListCreateView.as_view(), name="user-list-create"),
    path("users/reset-pin/", ResetPinView.as_view(), name="user-reset-pin"),
    path("users/<str:id_or_phone>/", UserDetailView.as_view(), name="user-detail"),
    path("users/<int:id>/change-pin/", ChangePinView.as_view(), name="user-change-pin"),
    path(
        "institutions/<str:institution_id>/memberships/",
        InstitutionMembershipListCreateView.as_view(),
        name="membership-list-create",
    ),
    path(
        "institutions/<str:institution_id>/memberships/<int:id>/",
        InstitutionMembershipDetailView.as_view(),
        name="membership-detail",
    ),
]
