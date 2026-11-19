"""Feedback and class-quality observation models (OCE-53 / M5.17)."""

from __future__ import annotations

import uuid

from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.institutions.models import TenantScopedModel


class FeedbackModerationStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending")
    APPROVED = "APPROVED", _("Approved")
    REJECTED = "REJECTED", _("Rejected")


class TeacherFeedback(TenantScopedModel):
    """Student feedback about a teacher for a subject/year (D74 policy)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student_profile = models.ForeignKey(
        "students.StudentProfile",
        on_delete=models.PROTECT,
        related_name="teacher_feedback",
    )
    teacher_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="feedback_received",
    )
    subject = models.ForeignKey(
        "academic.Subject", on_delete=models.PROTECT, related_name="teacher_feedback"
    )
    academic_year = models.ForeignKey(
        "academic.AcademicYear", on_delete=models.PROTECT, related_name="teacher_feedback"
    )
    clarity = models.PositiveSmallIntegerField()
    helpfulness = models.PositiveSmallIntegerField()
    pace = models.PositiveSmallIntegerField()
    conduct = models.PositiveSmallIntegerField()
    effectiveness = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True, default="")
    moderation_status = models.CharField(
        max_length=20,
        choices=FeedbackModerationStatus.choices,
        default=FeedbackModerationStatus.PENDING,
        db_index=True,
    )
    moderated_by_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="feedback_moderated",
    )
    moderated_at = models.DateTimeField(null=True, blank=True)
    moderation_comment = models.TextField(blank=True, default="")

    class Meta:
        db_table = "teacher_feedback"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=[
                    "institution",
                    "student_profile",
                    "teacher_membership",
                    "subject",
                    "academic_year",
                ],
                name="unique_student_teacher_feedback",
            ),
            models.CheckConstraint(
                condition=models.Q(clarity__gte=1, clarity__lte=5)
                & models.Q(helpfulness__gte=1, helpfulness__lte=5)
                & models.Q(pace__gte=1, pace__lte=5)
                & models.Q(conduct__gte=1, conduct__lte=5)
                & models.Q(effectiveness__gte=1, effectiveness__lte=5),
                name="teacher_feedback_rating_range",
            ),
        ]

    def __str__(self) -> str:
        return f"Feedback {self.id}"


class ClassQualityObservation(TenantScopedModel):
    """Head Teacher/Coaching Director class-quality review (D02 Flow B)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    academic_year = models.ForeignKey(
        "academic.AcademicYear", on_delete=models.PROTECT, related_name="quality_observations"
    )
    academic_class = models.ForeignKey(
        "academic.AcademicClass", on_delete=models.PROTECT, related_name="quality_observations"
    )
    teacher_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="quality_observations",
    )
    reviewer_membership = models.ForeignKey(
        "users.InstitutionMembership",
        on_delete=models.PROTECT,
        related_name="observations_made",
    )
    observation_date = models.DateField()
    regularity_notes = models.TextField(blank=True, default="")
    punctuality_notes = models.TextField(blank=True, default="")
    syllabus_progress_notes = models.TextField(blank=True, default="")
    observations = models.TextField()
    improvement_plan = models.TextField(blank=True, default="")
    teacher_response = models.TextField(blank=True, default="")
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "class_quality_observations"
        ordering = ["-observation_date", "-created_at"]
        indexes = [
            models.Index(
                fields=["institution", "teacher_membership", "observation_date"],
                name="idx_obs_inst_teacher_date",
            ),
        ]
