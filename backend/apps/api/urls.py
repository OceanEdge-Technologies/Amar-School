"""URL routing for API v1."""

from django.urls import path

from .views import ApiV1RootView

app_name = "api_v1"

urlpatterns = [
    path("", ApiV1RootView.as_view(), name="root"),
]
