"""URL routes for users, memberships, and OTP verification."""

from django.urls import path

from .views import (
    ApproveMembershipView,
    ChangePinView,
    GuardianDetailView,
    GuardianListCreateView,
    GuardianLookupView,
    InstitutionMembershipDetailView,
    InstitutionMembershipListCreateView,
    LoginView,
    LogoutView,
    MeView,
    MyMembershipsView,
    MyPermissionsView,
    OTPRequestView,
    OTPStatusView,
    OTPVerifyView,
    RefreshTokenView,
    RegisterWithOTPView,
    RejectMembershipView,
    ResetPinView,
    StudentGuardianDetailView,
    StudentGuardianListCreateView,
    UserDetailView,
    UserListCreateView,
)

app_name = "users"

urlpatterns = [
    # Authentication, Session & Token Lifecycle endpoints (AUTH-001, AUTH-006, SEC-001, SEC-004, D08)
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/refresh/", RefreshTokenView.as_view(), name="auth-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", MeView.as_view(), name="auth-me"),
    path("auth/me/permissions/", MyPermissionsView.as_view(), name="my-permissions"),
    path("me/memberships/", MyMembershipsView.as_view(), name="my-memberships"),
    # OTP challenge endpoints (AUTH-002, AUTH-003, AUTH-005, DEC-07)
    path("auth/otp/request/", OTPRequestView.as_view(), name="otp-request"),
    path("auth/otp/status/", OTPStatusView.as_view(), name="otp-status"),
    path("auth/otp/verify/", OTPVerifyView.as_view(), name="otp-verify"),
    path("auth/register/", RegisterWithOTPView.as_view(), name="auth-register"),
    # User identity endpoints
    path("users/", UserListCreateView.as_view(), name="user-list-create"),
    path("users/reset-pin/", ResetPinView.as_view(), name="user-reset-pin"),
    path("users/<str:id_or_phone>/", UserDetailView.as_view(), name="user-detail"),
    path("users/<int:id>/change-pin/", ChangePinView.as_view(), name="user-change-pin"),
    # Institution memberships & approval gates (DEC-07)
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
    path(
        "institutions/<str:institution_id>/memberships/<int:id>/approve/",
        ApproveMembershipView.as_view(),
        name="membership-approve",
    ),
    path(
        "institutions/<str:institution_id>/memberships/<int:id>/reject/",
        RejectMembershipView.as_view(),
        name="membership-reject",
    ),
    # Guardian contacts and student-guardian links (M3.6, OCE-68)
    path(
        "institutions/<str:institution_id>/guardians/",
        GuardianListCreateView.as_view(),
        name="guardian-list-create",
    ),
    path(
        "institutions/<str:institution_id>/guardians/lookup/",
        GuardianLookupView.as_view(),
        name="guardian-lookup",
    ),
    path(
        "institutions/<str:institution_id>/guardians/<uuid:id>/",
        GuardianDetailView.as_view(),
        name="guardian-detail",
    ),
    path(
        "institutions/<str:institution_id>/students/<int:student_id>/guardians/",
        StudentGuardianListCreateView.as_view(),
        name="student-guardian-list-create",
    ),
    path(
        "institutions/<str:institution_id>/students/<int:student_id>/guardians/<uuid:guardian_id>/",
        StudentGuardianDetailView.as_view(),
        name="student-guardian-detail",
    ),
]
