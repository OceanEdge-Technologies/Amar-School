"""Middleware for resolving, validating, and establishing tenant context for HTTP requests."""

import logging

from django.http import JsonResponse

from .context import clear_current_tenant, get_current_tenant_id, set_current_tenant
from .models import Institution, InstitutionStatus

logger = logging.getLogger("apps.institutions.middleware")


class TenantMiddleware:
    """Middleware for resolving, validating, and establishing tenant context for HTTP requests.

    Security & Isolation Rules:
    - Never trust client-supplied tenant IDs blindly for authorization.
    - If the user is authenticated:
        - If client provides X-Institution-ID, verify user has an active membership for that institution.
        - If user does not belong to that institution, reject with 403 Forbidden.
        - If client does not provide X-Institution-ID, and user belongs to a single/active institution, default to it.
    - If user is unauthenticated or on public/developer endpoints:
        - If X-Institution-ID is provided, verify the institution exists and is ACTIVE.
        - If nonexistent: 404 Not Found.
        - If suspended: 403 Forbidden.
    - Binds request.tenant and request.tenant_id.
    - Always clears tenant context in finally block to prevent thread contamination.
    - Reflects X-Institution-ID in response header when tenant context is active.
    """

    PUBLIC_AUTH_UNSCOPED_PREFIXES = (
        "/api/v1/auth/login",
        "/api/v1/auth/register",
        "/api/v1/auth/otp",
        "/api/v1/auth/reset-pin",
        "/api/v1/institutions/join-code",
    )

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        clear_current_tenant()
        if request.path.startswith(self.PUBLIC_AUTH_UNSCOPED_PREFIXES):
            request.tenant = None
            request.tenant_id = None
            try:
                return self.get_response(request)
            finally:
                clear_current_tenant()

        tenant = None

        header_val = request.headers.get("X-Institution-ID", "").strip()
        requested_inst_id = None
        if header_val:
            try:
                requested_inst_id = int(header_val)
            except ValueError:
                return JsonResponse(
                    {
                        "error": {
                            "code": "INVALID_TENANT_HEADER",
                            "message": "X-Institution-ID header must be a valid integer ID.",
                        }
                    },
                    status=400,
                )

        user = getattr(request, "user", None)
        is_authenticated = bool(user and user.is_authenticated)

        # Authenticate via TokenAuthentication if not already authenticated by session (AUTH-006)
        if not is_authenticated:
            try:
                from apps.users.authentication import TokenAuthentication

                auth_res = TokenAuthentication().authenticate(request)
                if auth_res:
                    user, _ = auth_res
                    request.user = user
                    is_authenticated = True
            except Exception:
                pass

        if requested_inst_id is not None:
            # 1. Verify existence of the requested institution
            try:
                tenant = Institution.objects.get(id=requested_inst_id)
            except Institution.DoesNotExist:
                return JsonResponse(
                    {
                        "error": {
                            "code": "INSTITUTION_NOT_FOUND",
                            "message": f"Institution with ID {requested_inst_id} does not exist.",
                        }
                    },
                    status=404,
                )

            # Check status
            if tenant.status == InstitutionStatus.SUSPENDED:
                return JsonResponse(
                    {
                        "error": {
                            "code": "INSTITUTION_SUSPENDED",
                            "message": "This institution is currently suspended.",
                        }
                    },
                    status=403,
                )

            # 2. Server-side membership authorization check
            if is_authenticated and not user.is_superuser:
                # Check if user has membership relation (M3.2+ provides user.memberships)
                if hasattr(user, "memberships"):
                    has_membership = user.memberships.model.all_objects.filter(
                        user=user, institution_id=tenant.id, status=InstitutionStatus.ACTIVE
                    ).exists()
                    if not has_membership:
                        logger.warning(
                            "User %s attempted unauthorized access to institution %s",
                            user.id,
                            tenant.id,
                        )
                        return JsonResponse(
                            {
                                "error": {
                                    "code": "FORBIDDEN_TENANT_ACCESS",
                                    "message": "You do not have active membership in the requested institution.",
                                }
                            },
                            status=403,
                        )
        elif is_authenticated and not user.is_superuser:
            # If no header is passed, check if authenticated user has memberships
            if hasattr(user, "memberships"):
                active_membership = (
                    user.memberships.model.all_objects.filter(
                        user=user, status=InstitutionStatus.ACTIVE
                    )
                    .order_by("-is_primary", "id")
                    .first()
                )
                if active_membership:
                    tenant = active_membership.institution

        # Attach to request and thread context
        request.tenant = tenant
        request.tenant_id = tenant.id if tenant else None

        if tenant:
            set_current_tenant(tenant)

        try:
            response = self.get_response(request)
            active_id = get_current_tenant_id()
            if active_id is not None:
                response["X-Institution-ID"] = str(active_id)
            return response
        finally:
            clear_current_tenant()
