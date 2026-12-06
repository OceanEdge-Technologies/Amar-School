"""URL routing for Institutions."""

from django.urls import path

from .views import (
    CurrentTenantView,
    InstitutionDetailView,
    InstitutionListCreateView,
    InstitutionOnboardView,
    JoinCodeLookupView,
    PublicInstitutionListView,
)

app_name = "institutions"

urlpatterns = [
    path("institutions/", InstitutionListCreateView.as_view(), name="institution-list-create"),
    path("institutions/current/", CurrentTenantView.as_view(), name="institution-current"),
    path(
        "institutions/public/",
        PublicInstitutionListView.as_view(),
        name="institution-public-list",
    ),
    path(
        "institutions/join-code/",
        JoinCodeLookupView.as_view(),
        name="institution-join-code",
    ),
    path(
        "institutions/onboard/",
        InstitutionOnboardView.as_view(),
        name="institution-onboard",
    ),
    path("institutions/<str:id>/", InstitutionDetailView.as_view(), name="institution-detail"),
]
