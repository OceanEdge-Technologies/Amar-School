"""URL routing for Institutions."""

from django.urls import path

from .views import (
    CurrentTenantView,
    InstitutionDetailView,
    InstitutionListCreateView,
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
    path("institutions/<str:id>/", InstitutionDetailView.as_view(), name="institution-detail"),
]
