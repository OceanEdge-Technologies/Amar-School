"""API views for User accounts, authentication, credential operations, and institution memberships."""

from uuid import UUID

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics, status
from rest_framework.exceptions import NotFound
from rest_framework.exceptions import PermissionDenied as DRFPermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.ratelimit import (
    LoginRateThrottle,
    OTPRateThrottle,
    OTPStatusRateThrottle,
    OTPVerifyRateThrottle,
)
from apps.institutions.context import tenant_context
from apps.institutions.models import Institution, InstitutionStatus
from apps.institutions.serializers import InstitutionSerializer

from .exceptions import (
    AccountInactiveError,
    AccountLockedError,
    AccountPendingError,
    AuthenticationFailedError,
    InvalidTokenError,
    TokenExpiredError,
    TokenReplayError,
)
from .models import (
    Guardian,
    GuardianRelationship,
    InstitutionMembership,
    MembershipStatus,
    OTPChallenge,
    OTPPurpose,
    StudentGuardian,
    User,
    UserRole,
)
from .permissions import (
    HasInstitutionPermission,
    PermissionKey,
    get_active_membership,
    get_institution_entitlements,
    get_institution_plan,
    get_user_permissions,
)
from .serializers import (
    ChangePinSerializer,
    CreateInstitutionMembershipSerializer,
    GuardianSerializer,
    InstitutionMembershipSerializer,
    LinkStudentGuardianSerializer,
    LoginSerializer,
    LogoutSerializer,
    MembershipApprovalActionSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    RegisterWithOTPSerializer,
    ResetPinSerializer,
    StudentGuardianSerializer,
    UpdateStudentGuardianLinkSerializer,
    UserRegistrationSerializer,
    UserSerializer,
)
from .services import (
    add_institution_membership,
    approve_institution_membership,
    change_pin,
    create_guardian,
    delete_guardian,
    get_otp_status_payload,
    link_student_guardian,
    login_user,
    logout_session,
    refresh_token_session,
    register_user,
    register_user_with_otp,
    reject_institution_membership,
    request_otp_challenge,
    reset_pin_with_otp,
    resolve_students_for_guardian_phone,
    unlink_student_guardian,
    update_account_status,
    update_guardian,
    update_membership_status,
    update_student_guardian_link,
    verify_otp_challenge,
)
from .validators import normalize_phone_number


def is_platform_staff(user) -> bool:
    """Return True only for authenticated platform staff accounts."""
    return bool(
        getattr(user, "is_authenticated", False)
        and (getattr(user, "is_staff", False) or getattr(user, "is_superuser", False))
    )


class IsPlatformStaff(BasePermission):
    """Restrict access to platform staff (is_staff or is_superuser)."""

    message = "Platform staff access required."

    def has_permission(self, request, view):
        return is_platform_staff(request.user)


class UserListCreateView(APIView):
    """List users or create a new user account (platform staff only)."""

    permission_classes = [IsAuthenticated, IsPlatformStaff]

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
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class UserDetailView(APIView):
    """Retrieve or update a user account by ID or phone number."""

    permission_classes = [IsAuthenticated]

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

    def _get_visible_user(self, request, lookup):
        """Resolve a target user, concealing other accounts from non-staff callers."""
        user = self._get_user(lookup)
        if not is_platform_staff(request.user) and request.user.pk != user.pk:
            raise NotFound("User not found.")
        return user

    def get(self, request, id_or_phone):
        user = self._get_visible_user(request, id_or_phone)
        return Response(UserSerializer(user).data, status=status.HTTP_200_OK)

    def patch(self, request, id_or_phone):
        user = self._get_visible_user(request, id_or_phone)

        if "status" in request.data and not is_platform_staff(request.user):
            raise DRFPermissionDenied("Only platform staff may change account status.")

        name = request.data.get("name")
        status_val = request.data.get("status")

        if name is not None:
            user.name = str(name).strip()
            user.save(update_fields=["name", "updated_at"])

        if status_val is not None:
            try:
                user = update_account_status(user, status_val, actor=request.user)
            except DjangoValidationError as exc:
                return Response({"error": exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        return Response(UserSerializer(user).data, status=status.HTTP_200_OK)


class ChangePinView(APIView):
    """Change the signed-in user's PIN after verifying the existing PIN.

    Self-service only: the authenticated user may change only their own PIN.
    Administrative resets must use the OTP-verified reset flow. Rate limiting
    prevents brute-forcing the existing four-digit PIN.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [LoginRateThrottle]

    def post(self, request, id):
        if request.user.pk != int(id):
            raise NotFound("User not found.")
        user = request.user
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
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class ResetPinView(APIView):
    """OTP-verified PIN reset (AUTH-003, D08/SEC-008).

    Account recovery remains available without login, but a bare phone + new PIN
    is never enough: a single-use PIN_RESET verification token or OTP code is required.
    """

    permission_classes = [AllowAny]
    throttle_classes = [OTPRateThrottle]

    def post(self, request):
        serializer = ResetPinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            reset_pin_with_otp(
                phone_number=serializer.validated_data["phone_number"],
                new_pin=serializer.validated_data["new_pin"],
                verification_token=serializer.validated_data.get("verification_token") or None,
                otp_code=serializer.validated_data.get("otp_code") or None,
                challenge_id=serializer.validated_data.get("challenge_id"),
                actor=getattr(request, "user", None),
            )
            return Response({"message": "PIN reset successfully."}, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class BaseMembershipView(APIView):
    """Authenticated, tenant-scoped base for institution membership administration."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.MEMBERSHIP_MANAGE

    def initial(self, request, *args, **kwargs):
        institution_id = kwargs.get("institution_id")
        if not institution_id:
            raise DRFValidationError({"institution": "Institution identifier is required."})
        if str(institution_id).isdigit():
            request.tenant = generics.get_object_or_404(Institution, id=int(institution_id))
        else:
            request.tenant = generics.get_object_or_404(Institution, code=institution_id)
        super().initial(request, *args, **kwargs)

    def get_institution(self, request) -> Institution:
        return request.tenant

    def get_membership(self, request, membership_id: int) -> InstitutionMembership:
        institution = self.get_institution(request)
        with tenant_context(institution.id):
            membership = generics.get_object_or_404(
                InstitutionMembership, id=membership_id, institution=institution
            )
        self.check_object_permissions(request, membership)
        return membership


class InstitutionMembershipListCreateView(BaseMembershipView):
    """List memberships for an institution or add a user membership."""

    def get(self, request, institution_id):
        inst = self.get_institution(request)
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
        inst = self.get_institution(request)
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
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class InstitutionMembershipDetailView(BaseMembershipView):
    """Retrieve or update an institution membership."""

    def get(self, request, institution_id, id):
        membership = self.get_membership(request, id)
        return Response(InstitutionMembershipSerializer(membership).data, status=status.HTTP_200_OK)

    def patch(self, request, institution_id, id):
        membership = self.get_membership(request, id)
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
    """Request or resend an idempotent, rate-limited SMS OTP challenge."""

    permission_classes = [AllowAny]
    throttle_classes = [OTPRateThrottle]

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        phone_number = serializer.validated_data["phone_number"]
        purpose = serializer.validated_data["purpose"]
        if (
            purpose == OTPPurpose.REGISTRATION
            and User.objects.filter(phone_number=phone_number).exists()
        ):
            return Response(
                {
                    "error": [
                        "An account with this phone number already exists. Please log in instead."
                    ]
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        inst = None
        inst_id = serializer.validated_data.get("institution_id")
        if inst_id:
            inst = generics.get_object_or_404(Institution, id=inst_id)

        try:
            result = request_otp_challenge(
                phone_number=phone_number,
                purpose=purpose,
                institution=inst,
                challenge_id=(
                    str(serializer.validated_data["challenge_id"])
                    if serializer.validated_data.get("challenge_id")
                    else None
                ),
                actor=getattr(request, "user", None),
            )

            status_payload = get_otp_status_payload(result.challenge)
            if result.exhausted:
                message = (
                    "Too many OTP attempts. Please use the OTP from the previous SMS; "
                    "sometimes the message takes a few minutes to arrive. You can request "
                    "a new code after the current code expires."
                )
            elif result.failed:
                message = (
                    "The SMS provider could not send the code. Please try again in "
                    f"{result.cooldown_remaining} seconds."
                )
            elif result.reused and not result.dispatched:
                message = (
                    "A code has already been sent. Please wait "
                    f"{result.cooldown_remaining} seconds before resending; you can use "
                    "the code you received now."
                )
            elif result.reused and result.dispatched:
                message = (
                    "The same code has been resent. You can also use the code from the "
                    "earlier SMS."
                )
            else:
                message = (
                    "Verification code sent. SMS can take a few minutes to arrive; the "
                    "same code remains valid."
                )

            data = {
                "challenge_id": str(result.challenge.id),
                "phone_number": result.challenge.phone_number,
                "purpose": result.challenge.purpose,
                "reused": result.reused,
                "dispatched": result.dispatched,
                "failed": result.failed,
                "attempts_exhausted": result.exhausted,
                "cooldown_remaining_seconds": status_payload["cooldown_remaining_seconds"],
                "resend_cooldown_seconds": getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 300),
                **status_payload,
                "delivery": {
                    "state": status_payload["delivery_state"],
                    "provider": status_payload["provider"],
                    "accepted_at": status_payload["accepted_at"],
                    "delivered_at": status_payload["delivered_at"],
                    "confirmed_by": status_payload["confirmed_by"],
                    "error_code": status_payload["error_code"],
                },
            }
            # Development-only convenience so the UI can exercise the flow without
            # tailing server logs. Never enabled by default outside development.
            if getattr(settings, "OTP_DEV_ECHO", False):
                data["dev_otp_code"] = result.raw_code

            return Response(
                {"success": True, "message": message, "data": data},
                status=status.HTTP_200_OK,
            )
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class OTPStatusView(APIView):
    """Return safe delivery and countdown status for an OTP challenge."""

    permission_classes = [AllowAny]
    throttle_classes = [OTPStatusRateThrottle]

    def get(self, request):
        challenge_id = request.query_params.get("challenge_id")
        raw_phone = request.query_params.get("phone_number")

        if not challenge_id or not raw_phone:
            return Response(
                {"error": ["challenge_id and phone_number are required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            UUID(str(challenge_id))
        except (ValueError, TypeError, AttributeError):
            return Response(
                {"error": ["challenge_id must be a valid UUID."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            normalized_phone = normalize_phone_number(raw_phone)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)

        challenge = OTPChallenge.objects.filter(
            id=challenge_id,
            phone_number=normalized_phone,
        ).first()
        if challenge is None:
            return Response(
                {"error": ["OTP challenge not found."]},
                status=status.HTTP_404_NOT_FOUND,
            )

        status_payload = get_otp_status_payload(challenge)
        return Response(
            {
                "success": True,
                "data": {
                    "challenge_id": str(challenge.id),
                    "phone_number": challenge.phone_number,
                    "purpose": challenge.purpose,
                    **status_payload,
                    "delivery": {
                        "state": status_payload["delivery_state"],
                        "provider": status_payload["provider"],
                        "accepted_at": status_payload["accepted_at"],
                        "delivered_at": status_payload["delivered_at"],
                        "confirmed_by": status_payload["confirmed_by"],
                        "error_code": status_payload["error_code"],
                    },
                },
            },
            status=status.HTTP_200_OK,
        )


class OTPVerifyView(APIView):
    """Verify submitted OTP code and receive a single-use verification token."""

    permission_classes = [AllowAny]
    throttle_classes = [OTPVerifyRateThrottle]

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
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class RegisterWithOTPView(APIView):
    """Register a new user account verified via SMS OTP (AUTH-002, DEC-07)."""

    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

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
                mode=vd.get("mode", ""),
                institution_name=vd.get("institution_name", ""),
                institution_type=vd.get("institution_type", "SCHOOL"),
                institution_code=vd.get("institution_code", ""),
                class_code=vd.get("class_code", ""),
                name_bn=vd.get("name_bn", ""),
                name_en=vd.get("name_en", ""),
                logo=vd.get("logo"),
                eiin_or_reg_no=vd.get("eiin_or_reg_no", ""),
                contact_phone=vd.get("contact_phone", ""),
                contact_email=vd.get("contact_email", ""),
                address=vd.get("address", ""),
                plan_id=vd.get("plan_id"),
                plan_code=vd.get("plan_code", ""),
            )
            payment_payload = None
            if (
                membership
                and membership.institution_id
                and membership.institution.status == InstitutionStatus.PENDING
            ):
                from apps.subscriptions.constants import PaymentStatus
                from apps.subscriptions.models import PaymentTransaction
                from apps.subscriptions.serializers import PlanSerializer

                txn = (
                    PaymentTransaction.objects.filter(
                        institution=membership.institution, status=PaymentStatus.PENDING
                    )
                    .select_related("plan")
                    .order_by("-created_at")
                    .first()
                )
                if txn is not None:
                    payment_payload = {
                        "required": True,
                        "reference": txn.provider_reference,
                        "amount": str(txn.amount),
                        "currency": txn.currency_code,
                        "gateway": txn.provider,
                        "plan": PlanSerializer(txn.plan).data,
                    }

            data = {
                "user": UserSerializer(user).data,
                "membership": (
                    InstitutionMembershipSerializer(membership).data if membership else None
                ),
                "institution": (
                    InstitutionSerializer(membership.institution).data
                    if membership and membership.institution_id
                    else None
                ),
                "payment": payment_payload,
            }
            return Response(data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class ApproveMembershipView(BaseMembershipView):
    """Approve a pending institution membership (DEC-07)."""

    def post(self, request, institution_id, id):
        self.get_membership(request, id)
        serializer = MembershipApprovalActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            membership = approve_institution_membership(
                membership_id=id,
                actor=request.user,
                student_data=serializer.validated_data.get("student"),
            )
            return Response(
                InstitutionMembershipSerializer(membership).data,
                status=status.HTTP_200_OK,
            )
        except PermissionDenied as exc:
            return Response({"error": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class RejectMembershipView(BaseMembershipView):
    """Reject a pending institution membership (DEC-07)."""

    def post(self, request, institution_id, id):
        self.get_membership(request, id)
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
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


def _set_auth_cookies(
    response, access_token: str | None = None, refresh_token: str | None = None
) -> None:
    samesite = getattr(settings, "AUTH_COOKIE_SAMESITE", "Lax")
    secure = getattr(settings, "AUTH_COOKIE_SECURE", False)
    httponly = getattr(settings, "AUTH_COOKIE_HTTPONLY", True)

    if access_token:
        access_lifetime = getattr(settings, "AUTH_ACCESS_TOKEN_LIFETIME", 900)
        cookie_name = getattr(settings, "AUTH_COOKIE_NAME_ACCESS", "access_token")
        response.set_cookie(
            cookie_name,
            access_token,
            max_age=access_lifetime,
            httponly=httponly,
            samesite=samesite,
            secure=secure,
            path="/",
        )

    if refresh_token:
        refresh_lifetime = getattr(settings, "AUTH_REFRESH_TOKEN_LIFETIME", 604800)
        cookie_name = getattr(settings, "AUTH_COOKIE_NAME_REFRESH", "refresh_token")
        response.set_cookie(
            cookie_name,
            refresh_token,
            max_age=refresh_lifetime,
            httponly=httponly,
            samesite=samesite,
            secure=secure,
            path="/",
        )


def _clear_auth_cookies(response) -> None:
    access_name = getattr(settings, "AUTH_COOKIE_NAME_ACCESS", "access_token")
    refresh_name = getattr(settings, "AUTH_COOKIE_NAME_REFRESH", "refresh_token")
    response.delete_cookie(access_name, path="/")
    response.delete_cookie(refresh_name, path="/")


class LoginView(APIView):
    """Authenticate using phone number and PIN (AUTH-001, AUTH-005, SEC-001, SEC-006)."""

    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        phone_number = serializer.validated_data["phone_number"]
        pin = serializer.validated_data["pin"]

        ip_address = request.META.get("HTTP_X_FORWARDED_FOR")
        if ip_address:
            ip_address = ip_address.split(",")[0].strip()
        else:
            ip_address = request.META.get("REMOTE_ADDR")

        user_agent = request.META.get("HTTP_USER_AGENT", "")

        try:
            auth_data = login_user(
                phone_number=phone_number,
                pin=pin,
                ip_address=ip_address,
                user_agent=user_agent,
            )
        except AccountLockedError as exc:
            return Response(
                {"error": {"code": "ACCOUNT_LOCKED", "message": str(exc)}},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        except AccountPendingError as exc:
            return Response(
                {"error": {"code": "ACCOUNT_PENDING", "message": str(exc)}},
                status=status.HTTP_403_FORBIDDEN,
            )
        except AccountInactiveError as exc:
            return Response(
                {"error": {"code": "ACCOUNT_INACTIVE", "message": str(exc)}},
                status=status.HTTP_403_FORBIDDEN,
            )
        except AuthenticationFailedError as exc:
            return Response(
                {"error": {"code": "INVALID_CREDENTIALS", "message": str(exc)}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except DjangoValidationError as exc:
            return Response(
                {"error": {"code": "VALIDATION_ERROR", "message": exc.messages}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        resp_payload = {
            "access_token": auth_data["access_token"],
            "refresh_token": auth_data["refresh_token"],
            "token_type": auth_data["token_type"],
            "expires_in": auth_data["expires_in"],
            "user": UserSerializer(auth_data["user"]).data,
            "memberships": InstitutionMembershipSerializer(
                auth_data["memberships"], many=True
            ).data,
            "pending_memberships": InstitutionMembershipSerializer(
                auth_data.get("pending_memberships", []), many=True
            ).data,
        }
        response = Response(resp_payload, status=status.HTTP_200_OK)
        _set_auth_cookies(
            response,
            access_token=auth_data["access_token"],
            refresh_token=auth_data["refresh_token"],
        )
        return response


class RefreshTokenView(APIView):
    """Rotate and refresh access token (AUTH-006, SEC-004, D08)."""

    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.data.get("refresh_token")
        if not refresh_token:
            cookie_name = getattr(settings, "AUTH_COOKIE_NAME_REFRESH", "refresh_token")
            refresh_token = request.COOKIES.get(cookie_name)

        if not refresh_token:
            return Response(
                {
                    "error": {
                        "code": "MISSING_TOKEN",
                        "message": "Refresh token is required in request body or cookie.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        ip_address = request.META.get("HTTP_X_FORWARDED_FOR")
        if ip_address:
            ip_address = ip_address.split(",")[0].strip()
        else:
            ip_address = request.META.get("REMOTE_ADDR")

        user_agent = request.META.get("HTTP_USER_AGENT", "")

        try:
            new_tokens = refresh_token_session(
                refresh_token=refresh_token,
                ip_address=ip_address,
                user_agent=user_agent,
            )
        except TokenReplayError as exc:
            response = Response(
                {"error": {"code": "TOKEN_REPLAY_DETECTED", "message": str(exc)}},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            _clear_auth_cookies(response)
            return response
        except (TokenExpiredError, InvalidTokenError) as exc:
            response = Response(
                {"error": {"code": "TOKEN_INVALID", "message": str(exc)}},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            _clear_auth_cookies(response)
            return response
        except AccountInactiveError as exc:
            return Response(
                {"error": {"code": "ACCOUNT_INACTIVE", "message": str(exc)}},
                status=status.HTTP_403_FORBIDDEN,
            )

        response = Response(new_tokens, status=status.HTTP_200_OK)
        _set_auth_cookies(
            response,
            access_token=new_tokens["access_token"],
            refresh_token=new_tokens["refresh_token"],
        )
        return response


class LogoutView(APIView):
    """Revoke session credentials and clear authentication cookies (SEC-004, D08)."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        refresh_token = serializer.validated_data.get("refresh_token")
        if not refresh_token:
            cookie_name = getattr(settings, "AUTH_COOKIE_NAME_REFRESH", "refresh_token")
            refresh_token = request.COOKIES.get(cookie_name)

        all_devices = serializer.validated_data.get("all_devices", False)
        auth_user = request.user if getattr(request.user, "is_authenticated", False) else None

        logout_session(
            refresh_token=refresh_token,
            user=auth_user,
            all_devices=all_devices,
        )

        response = Response(
            {"detail": "Logged out successfully."},
            status=status.HTTP_200_OK,
        )
        _clear_auth_cookies(response)
        return response


class MeView(APIView):
    """Return authenticated person and their available memberships without PIN (D07 4.2)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        memberships = (
            InstitutionMembership.all_objects.filter(
                user=user,
                status=MembershipStatus.ACTIVE,
            )
            .select_related("institution")
            .order_by("-is_primary", "institution__name")
        )
        pending_memberships = (
            InstitutionMembership.all_objects.filter(
                user=user,
                status=MembershipStatus.PENDING,
            )
            .select_related("institution")
            .order_by("institution__name")
        )

        return Response(
            {
                "user": UserSerializer(user).data,
                "memberships": InstitutionMembershipSerializer(memberships, many=True).data,
                "pending_memberships": InstitutionMembershipSerializer(
                    pending_memberships, many=True
                ).data,
            },
            status=status.HTTP_200_OK,
        )


class MyMembershipsView(APIView):
    """List memberships available to the authenticated person (D07 4.2)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        memberships = (
            InstitutionMembership.all_objects.filter(
                user=request.user,
                status=MembershipStatus.ACTIVE,
            )
            .select_related("institution")
            .order_by("-is_primary", "institution__name")
        )
        return Response(
            InstitutionMembershipSerializer(memberships, many=True).data,
            status=status.HTTP_200_OK,
        )


class MyPermissionsView(APIView):
    """Introspect effective role, action permissions, and subscription entitlements (D04, OCE-67)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        tenant = getattr(request, "tenant", None)

        if not tenant:
            inst_param = request.query_params.get("institution_id")
            if inst_param and inst_param.isdigit():
                tenant = Institution.objects.filter(id=int(inst_param)).first()

        if not tenant:
            primary_membership = (
                InstitutionMembership.all_objects.filter(
                    user=user,
                    status=MembershipStatus.ACTIVE,
                )
                .order_by("-is_primary", "id")
                .first()
            )
            if primary_membership:
                tenant = primary_membership.institution

        if not tenant:
            return Response(
                {
                    "institution_id": None,
                    "institution_name": None,
                    "institution_type": None,
                    "role": None,
                    "permissions": [],
                    "plan": None,
                    "entitlements": [],
                },
                status=status.HTTP_200_OK,
            )

        membership = get_active_membership(user, tenant)
        if not membership:
            return Response(
                {
                    "error": {
                        "code": "FORBIDDEN_TENANT_ACCESS",
                        "message": "You do not have active membership in the requested institution.",
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        permissions = sorted(get_user_permissions(user, tenant))
        plan = get_institution_plan(tenant)
        entitlements = sorted(get_institution_entitlements(tenant))

        return Response(
            {
                "institution_id": tenant.id,
                "institution_name": tenant.name,
                "institution_type": tenant.institution_type,
                "role": membership.role,
                "permissions": permissions,
                "plan": plan,
                "entitlements": entitlements,
            },
            status=status.HTTP_200_OK,
        )


# =============================================================================
# Guardian Contacts & Student Link Views (M3.6, OCE-68)
# =============================================================================


class BaseTenantView(APIView):
    """Base API view providing tenant context resolution from URL kwargs."""

    def initial(self, request, *args, **kwargs):
        inst_id = kwargs.get("institution_id")
        if inst_id:
            if str(inst_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(inst_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=inst_id)
        super().initial(request, *args, **kwargs)


class GuardianListCreateView(BaseTenantView):
    """List or create guardian contacts scoped to an institution (M3.6, OCE-68)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.GUARDIAN_VIEW,
        "POST": PermissionKey.GUARDIAN_MANAGE,
    }

    def get(self, request, institution_id):
        inst = request.tenant
        # Institution-wide directory listing is not accessible to students (D04 Section 5, PERM-T001)
        membership = get_active_membership(request.user, inst)
        if membership and membership.role == UserRole.STUDENT:
            raise DRFPermissionDenied(
                "Students may not browse the institution-wide guardian directory."
            )

        with tenant_context(inst.id):
            qs = Guardian.objects.filter(institution=inst)
            search = request.query_params.get("search")
            if search:
                from django.db.models import Q

                qs = qs.filter(Q(name__icontains=search) | Q(phone_number__icontains=search))
            phone = request.query_params.get("phone")
            if phone:
                qs = qs.filter(phone_number=normalize_phone_number(phone))
            is_active = request.query_params.get("is_active")
            if is_active is not None:
                qs = qs.filter(is_active=is_active.lower() in ("true", "1"))

            serializer = GuardianSerializer(qs, many=True)
            return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, institution_id):
        inst = request.tenant
        serializer = GuardianSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            guardian = create_guardian(
                institution=inst,
                name=serializer.validated_data["name"],
                phone_number=serializer.validated_data["phone_number"],
                relationship_label=serializer.validated_data.get("relationship_label", ""),
                email=serializer.validated_data.get("email", ""),
                notes=serializer.validated_data.get("notes", ""),
                is_active=serializer.validated_data.get("is_active", True),
                actor=request.user,
            )
            return Response(GuardianSerializer(guardian).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class GuardianDetailView(BaseTenantView):
    """Retrieve, update, or delete a guardian contact (M3.6, OCE-68)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.GUARDIAN_VIEW,
        "PATCH": PermissionKey.GUARDIAN_MANAGE,
        "PUT": PermissionKey.GUARDIAN_MANAGE,
        "DELETE": PermissionKey.GUARDIAN_MANAGE,
    }

    def _get_guardian(self, request, id):
        with tenant_context(request.tenant.id):
            guardian = generics.get_object_or_404(Guardian, id=id, institution=request.tenant)
            self.check_object_permissions(request, guardian)
            return guardian

    def get(self, request, institution_id, id):
        guardian = self._get_guardian(request, id)
        return Response(GuardianSerializer(guardian).data, status=status.HTTP_200_OK)

    def patch(self, request, institution_id, id):
        guardian = self._get_guardian(request, id)
        try:
            guardian = update_guardian(guardian, actor=request.user, **request.data)
            return Response(GuardianSerializer(guardian).data, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, institution_id, id):
        guardian = self._get_guardian(request, id)
        delete_guardian(guardian, actor=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class StudentGuardianListCreateView(BaseTenantView):
    """List or link guardian contacts for a student within an institution (M3.6, OCE-68)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.GUARDIAN_VIEW,
        "POST": PermissionKey.GUARDIAN_MANAGE,
    }

    def get(self, request, institution_id, student_id):
        inst = request.tenant
        student = generics.get_object_or_404(User, id=student_id)
        self.check_object_permissions(request, student)

        with tenant_context(inst.id):
            links = StudentGuardian.objects.filter(
                institution=inst, student=student
            ).select_related("student", "guardian")
            return Response(
                StudentGuardianSerializer(links, many=True).data, status=status.HTTP_200_OK
            )

    def post(self, request, institution_id, student_id):
        inst = request.tenant
        student = generics.get_object_or_404(User, id=student_id)
        serializer = LinkStudentGuardianSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        guardian = generics.get_object_or_404(
            Guardian, id=serializer.validated_data["guardian_id"], institution=inst
        )

        try:
            link = link_student_guardian(
                institution=inst,
                student=student,
                guardian=guardian,
                relationship=serializer.validated_data.get(
                    "relationship", GuardianRelationship.LEGAL_GUARDIAN
                ),
                relationship_label=serializer.validated_data.get("relationship_label", ""),
                is_primary=serializer.validated_data.get("is_primary", False),
                can_receive_sms=serializer.validated_data.get("can_receive_sms", True),
                actor=request.user,
            )
            return Response(StudentGuardianSerializer(link).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)


class StudentGuardianDetailView(BaseTenantView):
    """Update or unlink a student-guardian relationship (M3.6, OCE-68)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    method_permissions = {
        "GET": PermissionKey.GUARDIAN_VIEW,
        "PATCH": PermissionKey.GUARDIAN_MANAGE,
        "PUT": PermissionKey.GUARDIAN_MANAGE,
        "DELETE": PermissionKey.GUARDIAN_MANAGE,
    }

    def _get_link(self, request, student_id, guardian_id):
        with tenant_context(request.tenant.id):
            link = generics.get_object_or_404(
                StudentGuardian.objects.select_related("student", "guardian"),
                institution=request.tenant,
                student_id=student_id,
                guardian_id=guardian_id,
            )
            self.check_object_permissions(request, link)
            return link

    def get(self, request, institution_id, student_id, guardian_id):
        link = self._get_link(request, student_id, guardian_id)
        return Response(StudentGuardianSerializer(link).data, status=status.HTTP_200_OK)

    def patch(self, request, institution_id, student_id, guardian_id):
        link = self._get_link(request, student_id, guardian_id)
        serializer = UpdateStudentGuardianLinkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            link = update_student_guardian_link(
                link, actor=request.user, **serializer.validated_data
            )
            return Response(StudentGuardianSerializer(link).data, status=status.HTTP_200_OK)
        except DjangoValidationError as exc:
            payload = {"error": exc.messages}
            if hasattr(exc, "error_dict"):
                payload["details"] = exc.message_dict
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, institution_id, student_id, guardian_id):
        link = self._get_link(request, student_id, guardian_id)
        unlink_student_guardian(request.tenant, link.student, link.guardian, actor=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class GuardianLookupView(BaseTenantView):
    """Lookup guardians and linked students by phone number (M3.6, OCE-68)."""

    permission_classes = [IsAuthenticated, HasInstitutionPermission]
    required_permission = PermissionKey.GUARDIAN_VIEW

    def get(self, request, institution_id):
        # Institution-wide directory lookup is not accessible to students (D04 Section 5, PERM-T001)
        membership = get_active_membership(request.user, request.tenant)
        if membership and membership.role == UserRole.STUDENT:
            raise DRFPermissionDenied("Students may not perform guardian lookup.")

        phone = request.query_params.get("phone")
        if not phone:
            return Response(
                {"error": "phone query parameter is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        results = resolve_students_for_guardian_phone(
            institution_id=request.tenant.id,
            phone_number=phone,
        )
        return Response(results, status=status.HTTP_200_OK)
