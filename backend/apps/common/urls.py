"""Routing for common infrastructure endpoints (private media, audit logs, dev inspection)."""

from django.urls import path

from .audit.views import InstitutionAuditLogListView
from .notifications.views import (
    InstitutionSMSDetailView,
    InstitutionSMSListView,
    InstitutionSMSSendView,
)
from .storage.views import (
    StoredFileDetailView,
    StoredFileDownloadView,
    StoredFileListView,
    StoredFileUploadView,
    private_file_download_view,
)
from .tasks.views import (
    DeadLetterTaskDetailView,
    DeadLetterTaskListView,
    DeadLetterTaskRetryView,
)
from .views import dev_ai_preview_view, dev_messages_inspection_view

urlpatterns = [
    path(
        "media/private/<path:file_path>", private_file_download_view, name="private-media-download"
    ),
    path("dev/messages/", dev_messages_inspection_view, name="dev-messages"),
    path("dev/ai/", dev_ai_preview_view, name="dev-ai"),
    path(
        "institutions/<str:institution_id>/audit-logs/",
        InstitutionAuditLogListView.as_view(),
        name="institution-audit-logs",
    ),
    path(
        "institutions/<str:institution_id>/files/",
        StoredFileListView.as_view(),
        name="institution-files-list",
    ),
    path(
        "institutions/<str:institution_id>/files/upload/",
        StoredFileUploadView.as_view(),
        name="institution-files-upload",
    ),
    path(
        "institutions/<str:institution_id>/files/<uuid:id>/",
        StoredFileDetailView.as_view(),
        name="institution-files-detail",
    ),
    path(
        "institutions/<str:institution_id>/files/<uuid:id>/download/",
        StoredFileDownloadView.as_view(),
        name="institution-files-download",
    ),
    path(
        "institutions/<str:institution_id>/sms/",
        InstitutionSMSListView.as_view(),
        name="institution-sms-list",
    ),
    path(
        "institutions/<str:institution_id>/sms/send/",
        InstitutionSMSSendView.as_view(),
        name="institution-sms-send",
    ),
    path(
        "institutions/<str:institution_id>/sms/<uuid:id>/",
        InstitutionSMSDetailView.as_view(),
        name="institution-sms-detail",
    ),
    path(
        "institutions/<str:institution_id>/tasks/dead-letters/",
        DeadLetterTaskListView.as_view(),
        name="institution-dead-letters-list",
    ),
    path(
        "institutions/<str:institution_id>/tasks/dead-letters/<uuid:id>/",
        DeadLetterTaskDetailView.as_view(),
        name="institution-dead-letters-detail",
    ),
    path(
        "institutions/<str:institution_id>/tasks/dead-letters/<uuid:id>/retry/",
        DeadLetterTaskRetryView.as_view(),
        name="institution-dead-letters-retry",
    ),
]
