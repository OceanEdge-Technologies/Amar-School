"""REST API views for SMS, Push, Email, and In-App notification management (M4.3, M4.4)."""

from __future__ import annotations

from django.http import Http404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.common.ratelimit import SMSDispatchRateThrottle
from apps.institutions.models import Institution
from apps.users.models import UserRole
from apps.users.permissions import IsActiveTenantMember, get_active_membership

from .models import InAppNotification, NotificationDelivery, SMSMessage
from .serializers import (
    BulkSendSMSInputSerializer,
    DeviceTokenDeactivateSerializer,
    DeviceTokenRegisterSerializer,
    DeviceTokenSerializer,
    DispatchNotificationInputSerializer,
    InAppNotificationSerializer,
    NotificationDeliverySerializer,
    SendSMSInputSerializer,
    SMSMessageSerializer,
)
from .services import NotificationService, SMSService

# ==============================================================================
# SMS Views (M4.3)
# ==============================================================================


class BaseSMSTenantView(APIView):
    """Base API view providing tenant context resolution and privileged role check."""

    permission_classes = [IsAuthenticated, IsActiveTenantMember]

    def initial(self, request, *args, **kwargs):
        inst_id = kwargs.get("institution_id")
        if inst_id:
            if str(inst_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(inst_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=inst_id)
        super().initial(request, *args, **kwargs)

        membership = get_active_membership(request.user, request.tenant)
        if not membership or membership.role not in (
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
            UserRole.AUTHORIZED_STAFF,
        ):
            raise PermissionDenied(
                "Only administrative leadership and staff can manage SMS operations."
            )


class InstitutionSMSListView(BaseSMSTenantView):
    """List SMS dispatch logs for an institution."""

    def get(self, request, institution_id):
        tenant = request.tenant
        qs = SMSMessage.all_objects.filter(institution=tenant)

        # Filters
        status_param = request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param.upper())

        purpose_param = request.query_params.get("purpose")
        if purpose_param:
            qs = qs.filter(purpose=purpose_param.upper())

        recipient_param = request.query_params.get("recipient_phone")
        if recipient_param:
            qs = qs.filter(recipient_phone__icontains=recipient_param.strip())

        start_date = request.query_params.get("start_date")
        if start_date:
            qs = qs.filter(created_at__gte=start_date)

        end_date = request.query_params.get("end_date")
        if end_date:
            qs = qs.filter(created_at__lte=end_date)

        serializer = SMSMessageSerializer(qs[:100], many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class InstitutionSMSDetailView(BaseSMSTenantView):
    """Retrieve metadata and delivery status for a specific SMSMessage record."""

    def get(self, request, institution_id, id):
        tenant = request.tenant
        sms_record = SMSMessage.all_objects.filter(institution=tenant, id=id).first()
        if not sms_record:
            raise Http404("SMS record not found.")

        serializer = SMSMessageSerializer(sms_record)
        return Response(serializer.data, status=status.HTTP_200_OK)


class InstitutionSMSSendView(BaseSMSTenantView):
    """Dispatch a single or bulk outbound SMS message."""

    parser_classes = [JSONParser, FormParser]
    throttle_classes = [SMSDispatchRateThrottle]

    def post(self, request, institution_id):
        tenant = request.tenant
        request_id = get_current_request_id() or ""
        ip_addr = request.META.get("REMOTE_ADDR")

        # Check if single or bulk payload
        if "recipient_phones" in request.data:
            serializer = BulkSendSMSInputSerializer(data=request.data)
            if not serializer.is_valid():
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

            records = SMSService.send_bulk_sms(
                recipient_phones=serializer.validated_data["recipient_phones"],
                message_text=serializer.validated_data["message_text"],
                purpose=serializer.validated_data.get("purpose"),
                institution=tenant,
                sender_id=serializer.validated_data.get("sender_id"),
                sent_by_user=request.user,
                idempotency_key_prefix=serializer.validated_data.get("idempotency_key_prefix"),
            )
            return Response(
                {
                    "message": f"Bulk SMS queued for {len(records)} recipients.",
                    "total": len(records),
                    "dispatched_ids": [str(r.id) for r in records],
                },
                status=status.HTTP_201_CREATED,
            )
        else:
            serializer = SendSMSInputSerializer(data=request.data)
            if not serializer.is_valid():
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

            record = SMSService.send_single_sms(
                recipient_phone=serializer.validated_data["recipient_phone"],
                message_text=serializer.validated_data["message_text"],
                purpose=serializer.validated_data.get("purpose"),
                institution=tenant,
                sender_id=serializer.validated_data.get("sender_id"),
                sent_by_user=request.user,
                idempotency_key=serializer.validated_data.get("idempotency_key"),
                request_id=request_id,
                ip_address=ip_addr,
            )
            output = SMSMessageSerializer(record)
            return Response(output.data, status=status.HTTP_201_CREATED)


# ==============================================================================
# Push & Device Token Views (M4.4)
# ==============================================================================


class DeviceTokenView(APIView):
    """Register or deactivate push notification tokens for the authenticated user."""

    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, FormParser]

    def post(self, request):
        serializer = DeviceTokenRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data

        device = NotificationService.register_device_token(
            user=request.user,
            token=vd["token"],
            platform=vd.get("platform"),
            device_name=vd.get("device_name", ""),
        )
        return Response(
            {
                "message": "Device token registered successfully.",
                "device": DeviceTokenSerializer(device).data,
            },
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request):
        serializer = DeviceTokenDeactivateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data

        deactivated = NotificationService.deactivate_device_token(
            user=request.user,
            token=vd["token"],
        )
        if deactivated:
            return Response(
                {"message": "Device token deactivated successfully."},
                status=status.HTTP_200_OK,
            )
        return Response(
            {"message": "Device token not found or already inactive."},
            status=status.HTTP_404_NOT_FOUND,
        )


# ==============================================================================
# In-App Notification Views (M4.4)
# ==============================================================================


class InAppNotificationListView(APIView):
    """List in-app inbox notifications for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = InAppNotification.objects.filter(recipient=request.user)

        is_read_param = request.query_params.get("is_read")
        if is_read_param is not None:
            if is_read_param.lower() in ["true", "1"]:
                qs = qs.filter(is_read=True)
            elif is_read_param.lower() in ["false", "0"]:
                qs = qs.filter(is_read=False)

        category = request.query_params.get("category")
        if category:
            qs = qs.filter(category=category)

        total_count = qs.count()
        unread_count = InAppNotification.objects.filter(
            recipient=request.user, is_read=False
        ).count()

        serializer = InAppNotificationSerializer(qs[:100], many=True)
        return Response(
            {
                "count": total_count,
                "unread_count": unread_count,
                "results": serializer.data,
            }
        )


class InAppNotificationReadView(APIView):
    """Mark a specific in-app notification as read."""

    permission_classes = [IsAuthenticated]

    def post(self, request, notification_id):
        from django.core.exceptions import ValidationError

        try:
            notif = NotificationService.mark_in_app_read(
                user=request.user,
                notification_id=notification_id,
            )
        except ValidationError:
            raise Http404("Notification not found or access denied.") from None
        return Response(
            {
                "message": "Notification marked as read.",
                "notification": InAppNotificationSerializer(notif).data,
            },
            status=status.HTTP_200_OK,
        )


class InAppNotificationMarkAllReadView(APIView):
    """Mark all unread in-app notifications as read for current user."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        inst_id = request.data.get("institution_id")
        count = NotificationService.mark_all_in_app_read(
            user=request.user,
            institution_id=int(inst_id) if inst_id else None,
        )
        return Response(
            {"message": f"Marked {count} notifications as read.", "updated_count": count},
            status=status.HTTP_200_OK,
        )


class InAppNotificationUnreadCountView(APIView):
    """Get the unread notification badge count."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        inst_id = request.query_params.get("institution_id")
        count = NotificationService.get_unread_count(
            user=request.user,
            institution_id=int(inst_id) if inst_id else None,
        )
        return Response({"unread_count": count})


# ==============================================================================
# Multi-Channel Institution Notification Views (M4.4)
# ==============================================================================


class BaseNotificationTenantView(APIView):
    """Base API view providing tenant context resolution and staff authorization."""

    permission_classes = [IsAuthenticated, IsActiveTenantMember]

    def initial(self, request, *args, **kwargs):
        inst_id = kwargs.get("institution_id")
        if inst_id:
            if str(inst_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(inst_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=inst_id)
        super().initial(request, *args, **kwargs)

        membership = get_active_membership(request.user, request.tenant)
        if not membership or membership.role not in (
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
            UserRole.AUTHORIZED_STAFF,
        ):
            raise PermissionDenied(
                "Only administrative leadership and staff can manage notification operations."
            )


class InstitutionNotificationDispatchView(BaseNotificationTenantView):
    """Dispatch multi-channel notifications (Push, Email, In-App) to institution members."""

    parser_classes = [JSONParser, FormParser]

    def post(self, request, institution_id):
        serializer = DispatchNotificationInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data

        deliveries = NotificationService.dispatch_notification(
            recipients=vd["recipients"],
            channels=vd["channels"],
            title=vd["title"],
            body=vd["body"],
            institution=request.tenant,
            category=vd.get("category"),
            priority=vd.get("priority"),
            data=vd.get("data"),
            recipient_emails=vd.get("recipient_emails"),
            idempotency_key=vd.get("idempotency_key"),
            sent_by_user=request.user,
            is_async=True,
        )

        return Response(
            {
                "message": "Notification dispatch initiated successfully.",
                "total_deliveries": len(deliveries),
                "deliveries": NotificationDeliverySerializer(deliveries, many=True).data,
            },
            status=status.HTTP_201_CREATED,
        )


class InstitutionNotificationDeliveryListView(BaseNotificationTenantView):
    """List delivery logs for the institution across all channels."""

    def get(self, request, institution_id):
        qs = NotificationDelivery.all_objects.filter(institution=request.tenant)

        channel = request.query_params.get("channel")
        if channel:
            qs = qs.filter(channel=channel)

        status_param = request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)

        serializer = NotificationDeliverySerializer(qs[:100], many=True)
        return Response({"count": qs.count(), "results": serializer.data})


class InstitutionNotificationDeliveryDetailView(BaseNotificationTenantView):
    """Inspect status of a specific delivery record."""

    def get(self, request, institution_id, delivery_id):
        delivery = NotificationDelivery.all_objects.filter(
            id=delivery_id,
            institution=request.tenant,
        ).first()
        if not delivery:
            raise Http404("Notification delivery record not found.")

        serializer = NotificationDeliverySerializer(delivery)
        return Response(serializer.data)
