"""REST API views for feedback and observations (OCE-53 / M5.17)."""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.models import Institution
from apps.users.models import UserRole
from apps.users.permissions import (
    PermissionKey,
    get_active_membership,
    has_institution_permission,
)

from .models import ClassQualityObservation, TeacherFeedback
from .serializers import (
    ClassQualityObservationCreateSerializer,
    ClassQualityObservationSerializer,
    FeedbackModerationSerializer,
    ObservationResponseSerializer,
    TeacherFeedbackCreateSerializer,
    TeacherFeedbackSerializer,
)
from .services import FeedbackService


class BaseFeedbackView(APIView):
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        inst_id = kwargs.get("institution_id")
        if inst_id:
            if str(inst_id).isdigit():
                request.tenant = generics.get_object_or_404(Institution, id=int(inst_id))
            else:
                request.tenant = generics.get_object_or_404(Institution, code=inst_id)
        elif not getattr(request, "tenant", None):
            tenant_header = request.headers.get("X-Institution-ID") or request.query_params.get(
                "institution_id"
            )
            if tenant_header:
                if str(tenant_header).isdigit():
                    request.tenant = generics.get_object_or_404(Institution, id=int(tenant_header))
                else:
                    request.tenant = generics.get_object_or_404(Institution, code=tenant_header)
        super().initial(request, *args, **kwargs)

    def get_tenant(self, request) -> Institution:
        tenant = getattr(request, "tenant", None)
        if not tenant:
            raise DRFValidationError({"institution": "Active institution context is required."})
        return tenant

    def get_membership(self, request):
        membership = get_active_membership(request.user, self.get_tenant(request))
        if membership is None:
            raise PermissionDenied("No active membership in this institution.")
        return membership


class TeacherFeedbackListCreateView(BaseFeedbackView):
    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = FeedbackService.feedback_queryset(tenant, request.user, membership)
        status_filter = request.query_params.get("status")
        if status_filter and membership.role in (UserRole.HEAD_TEACHER, UserRole.COACHING_DIRECTOR):
            queryset = queryset.filter(moderation_status=status_filter.upper())
        return Response(
            {
                "count": queryset.count(),
                "results": TeacherFeedbackSerializer(
                    queryset, many=True, context={"membership": membership}
                ).data,
            }
        )

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        if not has_institution_permission(
            request.user, PermissionKey.FEEDBACK_TEACHER_SUBMIT, tenant
        ):
            raise PermissionDenied("Only students can submit feedback.")
        serializer = TeacherFeedbackCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            feedback = FeedbackService.submit_feedback(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
                **serializer.validated_data,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(
            TeacherFeedbackSerializer(feedback, context={"membership": membership}).data,
            status=status.HTTP_201_CREATED,
        )


class TeacherFeedbackModerateView(BaseFeedbackView):
    def post(self, request, id, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        if not has_institution_permission(request.user, PermissionKey.FEEDBACK_MODERATE, tenant):
            raise PermissionDenied("You cannot moderate feedback.")
        feedback = TeacherFeedback.all_objects.filter(institution=tenant, id=id).first()
        if feedback is None:
            raise NotFound("Feedback not found.")
        serializer = FeedbackModerationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            feedback = FeedbackService.moderate_feedback(
                feedback,
                decision=serializer.validated_data["decision"],
                comment=serializer.validated_data.get("comment", ""),
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(
            TeacherFeedbackSerializer(feedback, context={"membership": membership}).data
        )


class TeacherFeedbackSummaryView(BaseFeedbackView):
    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        teacher_id = request.query_params.get("teacher_membership_id")
        academic_year_id = request.query_params.get("academic_year_id")
        return Response(
            FeedbackService.summary(
                tenant,
                teacher_membership_id=teacher_id,
                academic_year_id=academic_year_id,
                membership=membership,
            )
        )


class ObservationListCreateView(BaseFeedbackView):
    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = FeedbackService.observations_queryset(tenant, request.user, membership)
        teacher_id = request.query_params.get("teacher_membership_id")
        if teacher_id:
            queryset = queryset.filter(teacher_membership_id=teacher_id)
        return Response(
            {
                "count": queryset.count(),
                "results": ClassQualityObservationSerializer(queryset, many=True).data,
            }
        )

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        if not has_institution_permission(
            request.user, PermissionKey.CLASS_QUALITY_REVIEW_CREATE, tenant
        ):
            raise PermissionDenied("Only leadership can create observations.")
        serializer = ClassQualityObservationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            observation = FeedbackService.create_observation(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
                **serializer.validated_data,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(
            ClassQualityObservationSerializer(observation).data,
            status=status.HTTP_201_CREATED,
        )


class ObservationDetailView(BaseFeedbackView):
    def _get(self, request, observation_id) -> ClassQualityObservation:
        membership = self.get_membership(request)
        queryset = FeedbackService.observations_queryset(
            self.get_tenant(request), request.user, membership
        )
        observation = queryset.filter(id=observation_id).first()
        if observation is None:
            raise NotFound("Observation not found.")
        return observation

    def get(self, request, id, *args, **kwargs):
        return Response(ClassQualityObservationSerializer(self._get(request, id)).data)


class ObservationRespondView(BaseFeedbackView):
    def post(self, request, id, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        observation = ClassQualityObservation.all_objects.filter(institution=tenant, id=id).first()
        if observation is None:
            raise NotFound("Observation not found.")
        if observation.teacher_membership_id != membership.id:
            raise PermissionDenied("Only the observed teacher can respond.")
        serializer = ObservationResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            observation = FeedbackService.respond_to_observation(
                observation,
                response=serializer.validated_data["response"],
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(ClassQualityObservationSerializer(observation).data)
