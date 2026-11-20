"""API for institution communication settings (OCE-55)."""

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.institutions.context import tenant_context
from apps.institutions.models import Institution
from apps.users.permissions import HasInstitutionPermission, PermissionKey

from .serializers import CommunicationSettingSerializer
from .services import CommunicationService


class CommunicationSettingView(APIView):
    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.MEMBERSHIP_MANAGE

    def initial(self, request, *args, **kwargs):
        institution_id = kwargs.get("institution_id") or request.headers.get("X-Institution-ID")
        if institution_id:
            if str(institution_id).isdigit():
                request.tenant = get_object_or_404(Institution, id=int(institution_id))
            else:
                request.tenant = get_object_or_404(Institution, code=institution_id)
        super().initial(request, *args, **kwargs)

    def _institution(self, request, institution_id=None):
        return getattr(request, "tenant", None)

    def get(self, request, institution_id=None):
        institution = self._institution(request, institution_id)
        if not institution:
            return Response(
                {"error": "Institution context required."}, status=status.HTTP_400_BAD_REQUEST
            )
        with tenant_context(institution.id):
            setting = CommunicationService.get_setting(institution)
        return Response(CommunicationSettingSerializer(setting).data)

    def patch(self, request, institution_id=None):
        institution = self._institution(request, institution_id)
        if not institution:
            return Response(
                {"error": "Institution context required."}, status=status.HTTP_400_BAD_REQUEST
            )
        with tenant_context(institution.id):
            setting = CommunicationService.get_setting(institution)
            serializer = CommunicationSettingSerializer(setting, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
        return Response(serializer.data)
