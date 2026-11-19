"""URLs for communication settings (OCE-55)."""

from django.urls import path

from .views import CommunicationSettingView

app_name = "communications"

urlpatterns = [
    path("communications/settings/", CommunicationSettingView.as_view(), name="settings"),
    path(
        "institutions/<str:institution_id>/communications/settings/",
        CommunicationSettingView.as_view(),
        name="inst-settings",
    ),
]
