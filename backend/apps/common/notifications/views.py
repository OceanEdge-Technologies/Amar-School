"""REST API views for tenant SMS inspection and dispatch (M4.3, OCE-73)."""

from __future__ import annotations

from django.http import Http404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.models import Institution
from apps.users.models import UserRole
from apps.users.permissions import IsActiveTenantMember, get_active_membership

from .models import SMSMessage
from .serializers import (
    BulkSendSMSInputSerializer,
    SendSMSInputSerializer,
    SMSMessageSerializer,
)
from .services import SMSService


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

        # Restrict SMS management/inspection to Head Teacher, Coaching Director, and Authorized Staff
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
