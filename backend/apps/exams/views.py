"""REST API views for exam setup (OCE-41 / M5.5)."""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.api.logging import get_current_request_id
from apps.institutions.models import Institution
from apps.users.permissions import HasInstitutionPermission, PermissionKey, get_active_membership

from .models import Exam, ExamType
from .serializers import (
    ExamCreateSerializer,
    ExamDecisionSerializer,
    ExamMarksSaveSerializer,
    ExamResultsSerializer,
    ExamSerializer,
    ExamTypeSerializer,
    ExamTypeWriteSerializer,
    ExamUpdateSerializer,
)
from .services import ExamService, MarksService

MAX_PAGE_SIZE = 100


def _parse_limit(request, default: int = 50) -> int:
    raw = request.query_params.get("limit")
    return min(int(raw), MAX_PAGE_SIZE) if raw and raw.isdigit() else default


def _parse_offset(request) -> int:
    raw = request.query_params.get("offset")
    return int(raw) if raw and raw.isdigit() else 0


class BaseExamView(APIView):
    permission_classes = [IsAuthenticated, HasInstitutionPermission]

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


class ExamTypeListCreateView(BaseExamView):
    method_permissions = {
        "GET": PermissionKey.EXAM_CREATE,
        "POST": PermissionKey.EXAM_CONFIG,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        queryset = ExamService.exam_types_queryset(tenant)
        is_active = request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1"))
        return Response(ExamTypeSerializer(queryset, many=True).data)

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        serializer = ExamTypeWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            exam_type = ExamService.create_exam_type(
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
        return Response(ExamTypeSerializer(exam_type).data, status=status.HTTP_201_CREATED)


class ExamTypeDetailView(BaseExamView):
    method_permissions = {
        "GET": PermissionKey.EXAM_CREATE,
        "PATCH": PermissionKey.EXAM_CONFIG,
    }

    def _get_type(self, request, type_id) -> ExamType:
        exam_type = ExamType.all_objects.filter(
            institution=self.get_tenant(request), id=type_id
        ).first()
        if exam_type is None:
            raise NotFound("Exam type not found.")
        return exam_type

    def get(self, request, id, *args, **kwargs):
        return Response(ExamTypeSerializer(self._get_type(request, id)).data)

    def patch(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        exam_type = self._get_type(request, id)
        serializer = ExamTypeWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            exam_type = ExamService.update_exam_type(
                exam_type,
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
        return Response(ExamTypeSerializer(exam_type).data)


class ExamListCreateView(BaseExamView):
    method_permissions = {
        "GET": PermissionKey.EXAM_CREATE,
        "POST": PermissionKey.EXAM_CREATE,
    }

    def get(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        queryset = ExamService.scoped_queryset(tenant, request.user, membership)

        class_id = request.query_params.get("class_id")
        if class_id:
            queryset = queryset.filter(academic_class_id=class_id)
        subject_id = request.query_params.get("subject_id")
        if subject_id:
            queryset = queryset.filter(subject_id=subject_id)
        exam_type_id = request.query_params.get("exam_type_id")
        if exam_type_id:
            queryset = queryset.filter(exam_type_id=exam_type_id)
        academic_year_id = request.query_params.get("academic_year_id")
        if academic_year_id:
            queryset = queryset.filter(academic_year_id=academic_year_id)
        status_value = request.query_params.get("status")
        if status_value:
            queryset = queryset.filter(status=status_value.upper())

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(subject__name__icontains=search)
                | Q(academic_class__name__icontains=search)
                | Q(exam_type__name__icontains=search)
            )

        total = queryset.count()
        limit = _parse_limit(request)
        offset = _parse_offset(request)
        page = queryset[offset : offset + limit]
        return Response({"count": total, "results": ExamSerializer(page, many=True).data})

    def post(self, request, *args, **kwargs):
        tenant = self.get_tenant(request)
        membership = self.get_membership(request)
        serializer = ExamCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            exam = ExamService.create_exam(
                institution=tenant,
                actor_user=request.user,
                actor_membership=membership,
                academic_year_id=data["academic_year_id"],
                exam_type_id=data["exam_type_id"],
                class_id=data["class_id"],
                subject_id=data["subject_id"],
                title=data["title"],
                exam_date=data.get("exam_date"),
                maximum_marks=data.get("maximum_marks"),
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(ExamSerializer(exam).data, status=status.HTTP_201_CREATED)


class ExamDetailView(BaseExamView):
    method_permissions = {
        "GET": PermissionKey.EXAM_CREATE,
        "PATCH": PermissionKey.EXAM_CREATE,
    }

    def _get_exam(self, request, exam_id) -> Exam:
        membership = self.get_membership(request)
        queryset = Exam.all_objects.filter(
            institution=self.get_tenant(request), id=exam_id
        ).select_related("exam_type", "academic_year", "academic_class", "subject")
        if membership.role == "TEACHER":
            queryset = queryset.filter(created_by_membership__user=request.user)
        exam = queryset.first()
        if exam is None:
            raise NotFound("Exam not found.")
        return exam

    def get(self, request, id, *args, **kwargs):
        return Response(ExamSerializer(self._get_exam(request, id)).data)

    def patch(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        exam = self._get_exam(request, id)
        serializer = ExamUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            exam = ExamService.update_exam(
                exam,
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
        return Response(ExamSerializer(exam).data)


class ExamMarksView(BaseExamView):
    required_permission = PermissionKey.EXAM_MARKS_ENTER

    def _exam(self, request, exam_id) -> Exam:
        membership = self.get_membership(request)
        queryset = Exam.all_objects.filter(
            institution=self.get_tenant(request), id=exam_id
        ).select_related("exam_type", "academic_class")
        if membership.role == "TEACHER":
            queryset = queryset.filter(created_by_membership__user=request.user)
        exam = queryset.first()
        if exam is None:
            raise NotFound("Exam not found.")
        return exam

    def get(self, request, id, *args, **kwargs):
        exam = self._exam(request, id)
        return Response({"exam_id": str(exam.id), "results": MarksService.roster(exam)})

    def put(self, request, id, *args, **kwargs):
        exam = self._exam(request, id)
        membership = self.get_membership(request)
        serializer = ExamMarksSaveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            counts = MarksService.save_marks(
                exam,
                records=[dict(row) for row in serializer.validated_data["records"]],
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(counts)


class ExamSubmitView(BaseExamView):
    required_permission = PermissionKey.EXAM_MARKS_ENTER

    def post(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        exam = (
            Exam.all_objects.filter(institution=self.get_tenant(request), id=id)
            .select_related("exam_type")
            .first()
        )
        if exam is None:
            raise NotFound("Exam not found.")
        try:
            exam = MarksService.submit_exam(
                exam,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        return Response(ExamSerializer(exam).data)


class ExamDecisionView(BaseExamView):
    required_permission = PermissionKey.EXAM_APPROVAL_DECIDE
    decision = "APPROVED"

    def post(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        exam = Exam.all_objects.filter(institution=self.get_tenant(request), id=id).first()
        if exam is None:
            raise NotFound("Exam not found.")
        serializer = ExamDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            exam = MarksService.decide_exam(
                exam,
                decision=self.decision,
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
        return Response(ExamSerializer(exam).data)


class ExamApproveView(ExamDecisionView):
    decision = "APPROVED"


class ExamRejectView(ExamDecisionView):
    decision = "REJECTED"


class ExamPublishView(BaseExamView):
    required_permission = PermissionKey.RESULT_PUBLISH

    def post(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        exam = (
            Exam.all_objects.filter(institution=self.get_tenant(request), id=id)
            .select_related("exam_type")
            .first()
        )
        if exam is None:
            raise NotFound("Exam not found.")
        try:
            exam, published_now = MarksService.publish_exam(
                exam,
                actor_user=request.user,
                actor_membership=membership,
                request_id=get_current_request_id() or "",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            ) from exc
        payload = ExamSerializer(exam).data
        payload["published_now"] = published_now
        return Response(payload)


class ExamResultsView(BaseExamView):
    required_permission = PermissionKey.RESULT_VIEW_PUBLISHED

    def get(self, request, id, *args, **kwargs):
        membership = self.get_membership(request)
        exam = (
            Exam.all_objects.filter(institution=self.get_tenant(request), id=id)
            .select_related("exam_type", "academic_class")
            .first()
        )
        if exam is None:
            raise NotFound("Exam not found.")
        payload = MarksService.results(exam, user=request.user, membership=membership)
        return Response(ExamResultsSerializer(payload).data)


class StudentResultsView(BaseExamView):
    required_permission = PermissionKey.RESULT_VIEW_PUBLISHED

    def get(self, request, student_id, *args, **kwargs):
        from apps.students.models import StudentProfile

        membership = self.get_membership(request)
        student = StudentProfile.all_objects.filter(
            institution=self.get_tenant(request), id=student_id
        ).first()
        if student is None:
            raise NotFound("Student not found.")
        if membership.role == "STUDENT" and student.user_id != request.user.id:
            raise PermissionDenied("Students can only view their own results.")
        return Response(
            {"results": MarksService.student_results(self.get_tenant(request), student.user)}
        )


class MyResultsView(BaseExamView):
    required_permission = PermissionKey.RESULT_VIEW_PUBLISHED

    def get(self, request, *args, **kwargs):
        membership = self.get_membership(request)
        if membership.role != "STUDENT":
            raise PermissionDenied("This endpoint is for student result views.")
        return Response(
            {"results": MarksService.student_results(self.get_tenant(request), request.user)}
        )
