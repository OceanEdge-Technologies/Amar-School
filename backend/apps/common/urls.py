"""Routing for common infrastructure endpoints (private media, audit logs, dev inspection)."""

from django.urls import path

from .audit.views import InstitutionAuditLogListView
from .notifications.views import (
    DeviceTokenView,
    InAppNotificationListView,
    InAppNotificationMarkAllReadView,
    InAppNotificationReadView,
    InAppNotificationUnreadCountView,
    InstitutionNotificationDeliveryDetailView,
    InstitutionNotificationDeliveryListView,
    InstitutionNotificationDispatchView,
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
    # Private media and development mocks
    path(
        "media/private/<path:file_path>", private_file_download_view, name="private-media-download"
    ),
    path("dev/messages/", dev_messages_inspection_view, name="dev-messages"),
    path("dev/ai/", dev_ai_preview_view, name="dev-ai"),
    # Device push tokens
    path("notifications/devices/", DeviceTokenView.as_view(), name="device-token-manage"),
    # In-App Notifications
    path(
        "notifications/in-app/",
        InAppNotificationListView.as_view(),
        name="in-app-notification-list",
    ),
    path(
        "notifications/in-app/<uuid:notification_id>/read/",
        InAppNotificationReadView.as_view(),
        name="in-app-notification-read",
    ),
    path(
        "notifications/in-app/mark-all-read/",
        InAppNotificationMarkAllReadView.as_view(),
        name="in-app-notification-mark-all-read",
    ),
    path(
        "notifications/in-app/unread-count/",
        InAppNotificationUnreadCountView.as_view(),
        name="in-app-notification-unread-count",
    ),
    # Multi-channel Institution Notifications
    path(
        "institutions/<str:institution_id>/notifications/dispatch/",
        InstitutionNotificationDispatchView.as_view(),
        name="institution-notifications-dispatch",
    ),
    path(
        "institutions/<str:institution_id>/notifications/deliveries/",
        InstitutionNotificationDeliveryListView.as_view(),
        name="institution-notifications-deliveries-list",
    ),
    path(
        "institutions/<str:institution_id>/notifications/deliveries/<uuid:delivery_id>/",
        InstitutionNotificationDeliveryDetailView.as_view(),
        name="institution-notifications-deliveries-detail",
    ),
    # Audit Logs
    path(
        "institutions/<str:institution_id>/audit-logs/",
        InstitutionAuditLogListView.as_view(),
        name="institution-audit-logs",
    ),
    # File Storage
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
    # SMS Messages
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
    # Dead Letter Tasks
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
