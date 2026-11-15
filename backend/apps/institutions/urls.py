"""URL routing for Institutions."""

from django.urls import path

from .views import CurrentTenantView, InstitutionDetailView, InstitutionListCreateView

app_name = "institutions"

urlpatterns = [
    path("institutions/", InstitutionListCreateView.as_view(), name="institution-list-create"),
    path("institutions/current/", CurrentTenantView.as_view(), name="institution-current"),
    path("institutions/<str:id>/", InstitutionDetailView.as_view(), name="institution-detail"),
]
