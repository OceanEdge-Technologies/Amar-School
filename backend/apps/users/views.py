"""API views for User accounts, credential operations, and institution memberships."""

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.institutions.context import tenant_context
from apps.institutions.models import Institution

from .models import InstitutionMembership, User
from .serializers import (
    ChangePinSerializer,
    CreateInstitutionMembershipSerializer,
    InstitutionMembershipSerializer,
    MembershipApprovalActionSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    RegisterWithOTPSerializer,
    ResetPinSerializer,
    UserRegistrationSerializer,
    UserSerializer,
)
from .services import (
    add_institution_membership,
    approve_institution_membership,
    change_pin,
    create_otp_challenge,
    register_user,
    register_user_with_otp,
    reject_institution_membership,
    reset_pin,
    update_account_status,
    update_membership_status,
    verify_otp_challenge,
)
from .validators import normalize_phone_number


class UserListCreateView(APIView):
    """List users or register a new user account."""

    permission_classes = [AllowAny]

    def get(self, request):
        qs = User.objects.all()
        phone_param = request.query_params.get("phone")
        if phone_param:
            try:
                normalized = normalize_phone_number(phone_param)
                qs = qs.filter(phone_number=normalized)
            except DjangoValidationError:
                qs = qs.none()

        serializer = UserSerializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = UserRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = register_user(
                phone_number=serializer.validated_data["phone_number"],
                pin=serializer.validated_data["pin"],
                name=serializer.validated_data.get("name", ""),
                status=serializer.validated_data.get("status"),
                actor=getattr(request, "user", None),
            )
            return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class UserDetailView(APIView):
    """Retrieve or update a user account by ID or phone number."""

    permission_classes = [AllowAny]

    def _get_user(self, lookup):
        if (
            str(lookup).isdigit()
            and not str(lookup).startswith("01")
            and not str(lookup).startswith("880")
        ):
            return generics.get_object_or_404(User, id=int(lookup))
        try:
            normalized = normalize_phone_number(lookup)
            return generics.get_object_or_404(User, phone_number=normalized)
        except DjangoValidationError:
            return generics.get_object_or_404(User, id=lookup if str(lookup).isdigit() else -1)

    def get(self, request, id_or_phone):
        user = self._get_user(id_or_phone)
        return Response(UserSerializer(user).data, status=status.HTTP_200_OK)

    def patch(self, request, id_or_phone):
        user = self._get_user(id_or_phone)
        name = request.data.get("name")
        status_val = request.data.get("status")

        if name is not None:
            user.name = name.strip()
            user.save(update_fields=["name", "updated_at"])

        if status_val is not None:
            try:
                user = update_account_status(user, status_val, actor=getattr(request, "user", None))
            except DjangoValidationError as exc:
                return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        return Response(UserSerializer(user).data, status=status.HTTP_200_OK)


class ChangePinView(APIView):
    """Change PIN verifying existing PIN first."""

    permission_classes = [AllowAny]

    def post(self, request, id):
        user = generics.get_object_or_404(User, id=id)
        serializer = ChangePinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            change_pin(
                user=user,
                old_pin=serializer.validated_data["old_pin"],
                new_pin=serializer.validated_data["new_pin"],
                actor=getattr(request, "user", None),
            )
            return Response({"message": "PIN changed successfully."}, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class ResetPinView(APIView):
    """Administrative or OTP-verified PIN reset."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResetPinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        phone_number = serializer.validated_data["phone_number"]
        user = generics.get_object_or_404(User, phone_number=phone_number)

        try:
            reset_pin(
                user=user,
                new_pin=serializer.validated_data["new_pin"],
                actor=getattr(request, "user", None),
            )
            return Response({"message": "PIN reset successfully."}, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class InstitutionMembershipListCreateView(APIView):
    """List memberships for an institution or add a user membership."""

    permission_classes = [AllowAny]

    def _get_institution(self, institution_id):
        if str(institution_id).isdigit():
            return generics.get_object_or_404(Institution, id=int(institution_id))
        return generics.get_object_or_404(Institution, code=institution_id)

    def get(self, request, institution_id):
        inst = self._get_institution(institution_id)
        with tenant_context(inst.id):
            memberships = InstitutionMembership.objects.filter(institution=inst).select_related(
                "user"
            )
            role_param = request.query_params.get("role")
            if role_param:
                memberships = memberships.filter(role=role_param.upper())
            serializer = InstitutionMembershipSerializer(memberships, many=True)
            return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, institution_id):
        inst = self._get_institution(institution_id)
        serializer = CreateInstitutionMembershipSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = generics.get_object_or_404(User, id=serializer.validated_data["user_id"])

        try:
            membership = add_institution_membership(
                user=user,
                institution=inst,
                role=serializer.validated_data["role"],
                status=serializer.validated_data.get("status"),
                is_primary=serializer.validated_data.get("is_primary", False),
                actor=getattr(request, "user", None),
            )
            return Response(
                InstitutionMembershipSerializer(membership).data,
                status=status.HTTP_201_CREATED,
            )
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class InstitutionMembershipDetailView(APIView):
    """Retrieve or update an institution membership."""

    permission_classes = [AllowAny]

    def _get_membership(self, institution_id, id):
        inst = (
            generics.get_object_or_404(
                Institution, id=int(institution_id) if str(institution_id).isdigit() else -1
            )
            if str(institution_id).isdigit()
            else generics.get_object_or_404(Institution, code=institution_id)
        )
        with tenant_context(inst.id):
            return generics.get_object_or_404(InstitutionMembership, id=id, institution=inst)

    def get(self, request, institution_id, id):
        membership = self._get_membership(institution_id, id)
        return Response(InstitutionMembershipSerializer(membership).data, status=status.HTTP_200_OK)

    def patch(self, request, institution_id, id):
        membership = self._get_membership(institution_id, id)
        status_val = request.data.get("status")

        if status_val:
            try:
                membership = update_membership_status(
                    membership, status_val, actor=getattr(request, "user", None)
                )
            except DjangoValidationError as exc:
                return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        return Response(InstitutionMembershipSerializer(membership).data, status=status.HTTP_200_OK)


class OTPRequestView(APIView):
    """Request a rate-limited OTP challenge dispatched via SMS."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        inst = None
        inst_id = serializer.validated_data.get("institution_id")
        if inst_id:
            inst = generics.get_object_or_404(Institution, id=inst_id)

        try:
            challenge, _ = create_otp_challenge(
                phone_number=serializer.validated_data["phone_number"],
                purpose=serializer.validated_data["purpose"],
                institution=inst,
                actor=getattr(request, "user", None),
            )
            return Response(
                {
                    "success": True,
                    "message": "Verification code sent successfully.",
                    "data": {
                        "challenge_id": str(challenge.id),
                        "phone_number": challenge.phone_number,
                        "purpose": challenge.purpose,
                        "expires_in_seconds": getattr(settings, "OTP_EXPIRY_SECONDS", 300),
                        "resend_cooldown_seconds": getattr(
                            settings, "OTP_RESEND_COOLDOWN_SECONDS", 60
                        ),
                    },
                },
                status=status.HTTP_200_OK,
            )
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class OTPVerifyView(APIView):
    """Verify submitted OTP code and receive a single-use verification token."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        challenge_id = serializer.validated_data.get("challenge_id")
        try:
            challenge, token = verify_otp_challenge(
                phone_number=serializer.validated_data["phone_number"],
                purpose=serializer.validated_data["purpose"],
                otp_code=serializer.validated_data["otp_code"],
                challenge_id=str(challenge_id) if challenge_id else None,
                actor=getattr(request, "user", None),
            )
            return Response(
                {
                    "success": True,
                    "message": "Phone number verified successfully.",
                    "data": {
                        "challenge_id": str(challenge.id),
                        "verified": True,
                        "verification_token": token,
                    },
                },
                status=status.HTTP_200_OK,
            )
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class RegisterWithOTPView(APIView):
    """Register a new user account verified via SMS OTP (AUTH-002, DEC-07)."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterWithOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        vd = serializer.validated_data
        try:
            user, membership = register_user_with_otp(
                phone_number=vd["phone_number"],
                pin=vd["pin"],
                name=vd.get("name", ""),
                verification_token=vd.get("verification_token"),
                otp_code=vd.get("otp_code"),
                challenge_id=str(vd.get("challenge_id")) if vd.get("challenge_id") else None,
                institution_id=vd.get("institution_id"),
                role=vd.get("role"),
                actor=getattr(request, "user", None),
            )
            data = {
                "user": UserSerializer(user).data,
                "membership": (
                    InstitutionMembershipSerializer(membership).data if membership else None
                ),
            }
            return Response(data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class ApproveMembershipView(APIView):
    """Approve a pending institution membership (DEC-07)."""

    def post(self, request, institution_id, id):
        try:
            membership = approve_institution_membership(
                membership_id=id,
                actor=request.user,
            )
            return Response(
                InstitutionMembershipSerializer(membership).data,
                status=status.HTTP_200_OK,
            )
        except PermissionDenied as exc:
            return Response({"error": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)


class RejectMembershipView(APIView):
    """Reject a pending institution membership (DEC-07)."""

    def post(self, request, institution_id, id):
        serializer = MembershipApprovalActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        reason = serializer.validated_data.get("reason", "")
        try:
            membership = reject_institution_membership(
                membership_id=id,
                actor=request.user,
                reason=reason,
            )
            return Response(
                InstitutionMembershipSerializer(membership).data,
                status=status.HTTP_200_OK,
            )
        except PermissionDenied as exc:
            return Response({"error": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)
