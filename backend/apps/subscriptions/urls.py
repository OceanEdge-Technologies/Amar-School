"""URL routes for subscription plans and entitlements (OCE-50 / M5.14)."""

from django.urls import path

from .views import (
    AvailablePlansView,
    CheckoutView,
    DemoPaymentConfirmView,
    EPSReturnView,
    InstitutionEntitlementsView,
    InstitutionListView,
    InstitutionPlanAssignmentsView,
    PaymentCallbackView,
    PaymentHistoryView,
    PendingPaymentView,
    PlanDetailView,
    PlanEntitlementsView,
    PlanListCreateView,
    PublicPlansView,
)

app_name = "subscriptions"

urlpatterns = [
    # Owner-only plan control area (D58, D07 Section 4.12)
    path("platform/plans/", PlanListCreateView.as_view(), name="plan-list-create"),
    path("platform/plans/<uuid:pk>/", PlanDetailView.as_view(), name="plan-detail"),
    path(
        "platform/plans/<uuid:pk>/entitlements/",
        PlanEntitlementsView.as_view(),
        name="plan-entitlements",
    ),
    path("platform/institutions/", InstitutionListView.as_view(), name="institution-list"),
    path(
        "platform/institutions/<int:institution_id>/plan-assignments/",
        InstitutionPlanAssignmentsView.as_view(),
        name="institution-plan-assignments",
    ),
    # Institution read-only snapshot (D61)
    path(
        "subscriptions/entitlements/",
        InstitutionEntitlementsView.as_view(),
        name="subscription-entitlements",
    ),
    # Payments (DEC-04): provider-neutral checkout + verified callbacks
    path(
        "subscriptions/plans/public/", PublicPlansView.as_view(), name="subscription-plans-public"
    ),
    path(
        "subscriptions/plans/public/", PublicPlansView.as_view(), name="subscription-plans-public"
    ),
    path("subscriptions/plans/", AvailablePlansView.as_view(), name="subscription-plans"),
    path("subscriptions/checkout/", CheckoutView.as_view(), name="subscription-checkout"),
    path(
        "subscriptions/payments/pending/",
        PendingPaymentView.as_view(),
        name="subscription-payment-pending",
    ),
    path(
        "subscriptions/payments/demo/confirm/",
        DemoPaymentConfirmView.as_view(),
        name="subscription-payment-demo-confirm",
    ),
    path(
        "subscriptions/payments/callback/",
        PaymentCallbackView.as_view(),
        name="subscription-payment-callback",
    ),
    path(
        "subscriptions/payments/eps/return/",
        EPSReturnView.as_view(),
        name="subscription-payment-eps-return",
    ),
    path("subscriptions/payments/", PaymentHistoryView.as_view(), name="subscription-payments"),
]
