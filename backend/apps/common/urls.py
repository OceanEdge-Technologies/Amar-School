"""Routing for common infrastructure endpoints (private media and dev inspection)."""

from django.urls import path

from .storage.views import private_file_download_view
from .views import dev_ai_preview_view, dev_messages_inspection_view

app_name = "common"

urlpatterns = [
    path("media/private/<path:file_path>", private_file_download_view, name="private-media-download"),
    path("dev/messages/", dev_messages_inspection_view, name="dev-messages"),
    path("dev/ai/", dev_ai_preview_view, name="dev-ai"),
]
