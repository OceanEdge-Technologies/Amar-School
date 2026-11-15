"""API views for Institutions and tenant resolution."""

import uuid

from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .context import get_current_tenant, get_current_tenant_id
from .models import Institution
from .serializers import InstitutionSerializer


class InstitutionListCreateView(generics.ListCreateAPIView):
    """List institutions or register a new institution tenant."""

    queryset = Institution.objects.all().order_by("name")
    serializer_class = InstitutionSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        qs = super().get_queryset()
        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param.upper())
        type_param = self.request.query_params.get("type")
        if type_param:
            qs = qs.filter(institution_type=type_param.upper())
        return qs


class InstitutionDetailView(generics.RetrieveUpdateAPIView):
    """Retrieve or update an institution by ID or unique slug code."""

    queryset = Institution.objects.all()
    serializer_class = InstitutionSerializer
    permission_classes = [AllowAny]
    lookup_field = "id"

    def get_object(self):
        lookup_val = self.kwargs.get(self.lookup_field)
        if str(lookup_val).isdigit():
            return generics.get_object_or_404(Institution, id=int(lookup_val))
        return generics.get_object_or_404(Institution, code=lookup_val)


class CurrentTenantView(APIView):
    """Inspect the active tenant context for the current request."""

    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        tenant_id = get_current_tenant_id()
        tenant = get_current_tenant()
        request_id = getattr(request, "request_id", str(uuid.uuid4()))

        if tenant:
            data = InstitutionSerializer(tenant).data
        elif tenant_id:
            try:
                inst = Institution.objects.get(id=tenant_id)
                data = InstitutionSerializer(inst).data
            except Institution.DoesNotExist:
                data = {"id": tenant_id, "name": "Unknown", "status": "UNKNOWN"}
        else:
            data = None

        return Response(
            {
                "data": {
                    "is_scoped": tenant_id is not None,
                    "tenant_id": tenant_id,
                    "tenant": data,
                },
                "meta": {
                    "request_id": request_id,
                },
            },
            status=status.HTTP_200_OK,
        )
