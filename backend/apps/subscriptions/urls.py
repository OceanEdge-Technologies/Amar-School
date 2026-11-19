"""URL routes for subscription plans and entitlements (OCE-50 / M5.14)."""

from django.urls import path

from .views import (
    InstitutionEntitlementsView,
    InstitutionListView,
    InstitutionPlanAssignmentsView,
    PlanDetailView,
    PlanEntitlementsView,
    PlanListCreateView,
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
]
