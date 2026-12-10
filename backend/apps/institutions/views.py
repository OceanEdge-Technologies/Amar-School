"""API views for Institutions and tenant resolution."""

import uuid
from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.academic.constants import AcademicYearStatus
from apps.academic.models import AcademicYear
from apps.academic.serializers import AcademicYearSerializer
from apps.subscriptions.serializers import PlanSerializer
from apps.subscriptions.services import SubscriptionService
from apps.users.models import InstitutionMembership, MembershipStatus, UserRole
from apps.users.permissions import get_active_membership
from apps.users.serializers import InstitutionMembershipSerializer
from apps.users.services import add_institution_membership, generate_institution_join_code

from .context import get_current_tenant, get_current_tenant_id, tenant_context
from .models import Institution, InstitutionStatus, InstitutionType
from .serializers import (
    InstitutionOnboardSerializer,
    InstitutionSerializer,
    JoinCodeInstitutionSerializer,
    PublicInstitutionSerializer,
)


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
    parser_classes = [MultiPartParser, FormParser, JSONParser]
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


class JoinCodeLookupView(APIView):
    """Privacy-safe lookup of an active institution (for staff/teachers) or class (for students)."""

    permission_classes = [AllowAny]

    def get(self, request):
        from apps.academic.models import AcademicClass

        raw_code = (request.query_params.get("code") or "").strip().lower()
        role = (request.query_params.get("role") or "").strip().upper()
        if not raw_code:
            return Response(
                {"error": "Join code is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if role == UserRole.STUDENT:
            academic_class = (
                AcademicClass.all_objects.select_related("institution", "academic_year")
                .filter(
                    join_code__iexact=raw_code,
                    is_active=True,
                    institution__status=InstitutionStatus.ACTIVE,
                )
                .first()
            )
            if academic_class is None:
                if Institution.objects.filter(
                    code__iexact=raw_code,
                    status=InstitutionStatus.ACTIVE,
                ).exists():
                    return Response(
                        {
                            "error": (
                                "Students must join using a Class Code from their teacher "
                                "or head teacher, not the school code."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                return Response(
                    {"error": "No active class found with this class code."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            payload = JoinCodeInstitutionSerializer(academic_class.institution).data
            payload.update(
                {
                    "class_id": str(academic_class.id),
                    "class_name": academic_class.name,
                    "class_type": academic_class.class_type,
                    "class_code": academic_class.join_code,
                    "academic_year_id": (
                        str(academic_class.academic_year_id)
                        if academic_class.academic_year_id
                        else None
                    ),
                    "academic_year_name": (
                        academic_class.academic_year.name
                        if academic_class.academic_year_id
                        else None
                    ),
                }
            )
            return Response(payload, status=status.HTTP_200_OK)

        institution = Institution.objects.filter(
            code__iexact=raw_code,
            status=InstitutionStatus.ACTIVE,
        ).first()
        if institution is None:
            if AcademicClass.all_objects.filter(
                join_code__iexact=raw_code,
                is_active=True,
                institution__status=InstitutionStatus.ACTIVE,
            ).exists():
                return Response(
                    {
                        "error": (
                            "This is a student Class Code. Teachers and staff must join "
                            "using the School Join Code."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return Response(
                {"error": "No institution found with this join code."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(JoinCodeInstitutionSerializer(institution).data, status=status.HTTP_200_OK)


class InstitutionOnboardView(APIView):
    """Create the first institution for a leadership account after sign-up.

    Used by the post-registration onboarding flow: a Head Teacher or Coaching
    Director signs up without a school, then creates it here with optional logo
    and school info. The creator becomes active leadership and a default academic
    year is created so classes and the timetable work immediately. The generated
    ``code`` is the join code teachers, staff, and students use to join.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        if InstitutionMembership.all_objects.filter(
            user=request.user, status=MembershipStatus.ACTIVE
        ).exists():
            raise PermissionDenied("This account already belongs to an institution.")

        serializer = InstitutionOnboardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        institution_type = data["institution_type"]
        try:
            selected_plan = SubscriptionService.resolve_onboarding_plan(
                institution_type=institution_type,
                plan_id=data.get("plan_id"),
                plan_code=data.get("plan_code", ""),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc

        leadership_role = (
            UserRole.COACHING_DIRECTOR
            if institution_type == InstitutionType.COACHING_CENTER
            else UserRole.HEAD_TEACHER
        )

        requires_payment = bool(selected_plan is not None and selected_plan.price_amount > 0)
        pending_txn = None
        with transaction.atomic():
            institution = Institution.objects.create(
                name=data["name"].strip(),
                code=data.get("code")
                or generate_institution_join_code(data["name"], institution_type),
                institution_type=institution_type,
                status=InstitutionStatus.PENDING if requires_payment else InstitutionStatus.ACTIVE,
                logo=data.get("logo"),
                eiin_or_reg_no=data.get("eiin_or_reg_no", "").strip(),
                contact_phone=(
                    data.get("contact_phone", "").strip()
                    or getattr(request.user, "phone_number", "")
                ),
                contact_email=data.get("contact_email", "").strip(),
                address=data.get("address", "").strip(),
                created_by=request.user,
            )
            with tenant_context(institution.id):
                membership = add_institution_membership(
                    user=request.user,
                    institution=institution,
                    role=leadership_role,
                    status=MembershipStatus.ACTIVE,
                    is_primary=True,
                    actor=None,
                )
                year = timezone.localdate().year
                academic_year = AcademicYear.objects.create(
                    institution=institution,
                    name=str(year),
                    code=f"ay-{year}",
                    start_date=date(year, 1, 1),
                    end_date=date(year, 12, 31),
                    status=AcademicYearStatus.ACTIVE,
                    is_active=True,
                )
                if requires_payment and selected_plan is not None:
                    pending_txn = SubscriptionService.create_pending_payment(
                        institution=institution,
                        plan=selected_plan,
                        actor_user=request.user,
                    )
                elif selected_plan is not None:
                    SubscriptionService.assign_plan(
                        institution=institution,
                        plan=selected_plan,
                        actor_user=request.user,
                        note="Selected during onboarding",
                    )

        payment_payload = None
        if pending_txn is not None and selected_plan is not None:
            payment_payload = {
                "required": True,
                "reference": pending_txn.provider_reference,
                "amount": str(pending_txn.amount),
                "currency": pending_txn.currency_code,
                "gateway": pending_txn.provider,
                "plan": PlanSerializer(selected_plan).data,
            }

        return Response(
            {
                "institution": InstitutionSerializer(institution).data,
                "membership": InstitutionMembershipSerializer(membership).data,
                "academic_year": AcademicYearSerializer(academic_year).data,
                "plan": PlanSerializer(selected_plan).data if selected_plan else None,
                "payment": payment_payload,
            },
            status=status.HTTP_201_CREATED,
        )
