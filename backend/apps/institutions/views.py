"""API views for Institutions and tenant resolution."""

import uuid

from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.models import UserRole
from apps.users.permissions import get_active_membership

from .context import get_current_tenant, get_current_tenant_id
from .models import Institution, InstitutionStatus
from .serializers import InstitutionSerializer, PublicInstitutionSerializer


def is_platform_staff(user) -> bool:
    return bool(
        getattr(user, "is_authenticated", False)
        and (getattr(user, "is_staff", False) or getattr(user, "is_superuser", False))
    )


class IsPlatformStaff(BasePermission):
    """Restrict platform owner/control operations to Django staff or superusers."""

    message = "Platform staff access required."

    def has_permission(self, request, view):
        return is_platform_staff(request.user)


class InstitutionListCreateView(generics.ListCreateAPIView):
    """Platform-staff-only institution directory and tenant onboarding."""

    queryset = Institution.objects.all().order_by("name")
    serializer_class = InstitutionSerializer
    permission_classes = [IsAuthenticated, IsPlatformStaff]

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
    """Retrieve/update an institution for platform staff or its active members.

    Non-members receive 404 so institution existence is not disclosed. Only
    platform staff and the institution's Head Teacher/Coaching Director may
    mutate the profile.
    """

    queryset = Institution.objects.all()
    serializer_class = InstitutionSerializer
    permission_classes = [IsAuthenticated]
    lookup_field = "id"
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        lookup_val = self.kwargs.get(self.lookup_field)
        if str(lookup_val).isdigit():
            institution = generics.get_object_or_404(Institution, id=int(lookup_val))
        else:
            institution = generics.get_object_or_404(Institution, code=lookup_val)

        if is_platform_staff(self.request.user):
            return institution

        membership = get_active_membership(self.request.user, institution)
        if membership is None:
            raise NotFound("Institution not found.")
        if self.request.method in ("PUT", "PATCH") and membership.role not in (
            UserRole.HEAD_TEACHER,
            UserRole.COACHING_DIRECTOR,
        ):
            raise PermissionDenied("Only institution leadership may update this profile.")
        return institution


class CurrentTenantView(APIView):
    """Inspect the active tenant context for the current authenticated request."""

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        tenant_id = get_current_tenant_id()
        tenant = get_current_tenant()
        request_id = getattr(request, "request_id", str(uuid.uuid4()))

        if tenant_id and not is_platform_staff(request.user):
            resolved = tenant or Institution.objects.filter(id=tenant_id).first()
            if resolved is None or get_active_membership(request.user, resolved) is None:
                raise PermissionDenied("No active membership in this institution.")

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


class PublicInstitutionListView(generics.ListAPIView):
    """Anonymous, privacy-safe list of active tenants for registration."""

    serializer_class = PublicInstitutionSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        return Institution.objects.filter(status=InstitutionStatus.ACTIVE).order_by("name")
