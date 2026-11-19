"""Leave workflow API, permission and history tests (OCE-46)."""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.common.audit.models import AuditEvent
from apps.leaves.models import LeaveDecision, LeaveRecipient
from apps.leaves.tests.conftest import auth_client


def _payload(start="2026-11-17", end="2026-11-18", reason="Medical leave"):
    return {"start_date": start, "end_date": end, "reason": reason}


@pytest.mark.django_db
class TestLeaveSubmission:
    def test_student_submits_and_all_teachers_are_recipients(
        self, student_client, student_leave, teacher_membership, head_membership
    ):
        recipient_ids = set(
            LeaveRecipient.all_objects.filter(leave_application=student_leave).values_list(
                "teacher_membership_id", flat=True
            )
        )
        assert teacher_membership.id in recipient_ids
        assert head_membership.id in recipient_ids
        assert AuditEvent.all_objects.filter(action_code="leave.submitted").exists()

    def test_teacher_submits_teacher_leave(self, teacher_client):
        response = teacher_client.post(
            "/api/v1/leave-applications/", data=_payload(), format="json"
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["applicant_type"] == "TEACHER"

    def test_overlapping_request_rejected(self, student_client, student_leave):
        response = student_client.post(
            "/api/v1/leave-applications/", data=_payload(), format="json"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_invalid_dates_and_missing_reason_rejected(self, student_client):
        bad_dates = student_client.post(
            "/api/v1/leave-applications/",
            data=_payload(start="2026-11-20", end="2026-11-18"),
            format="json",
        )
        assert bad_dates.status_code == status.HTTP_400_BAD_REQUEST

        no_reason = student_client.post(
            "/api/v1/leave-applications/",
            data=_payload(start="2026-12-01", end="2026-12-02", reason=""),
            format="json",
        )
        assert no_reason.status_code == status.HTTP_400_BAD_REQUEST

    def test_head_teacher_cannot_submit_teacher_leave(self, head_client):
        response = head_client.post("/api/v1/leave-applications/", data=_payload(), format="json")
        assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestLeaveDecisions:
    def test_teacher_approves_student_leave(self, teacher_client, student_leave):
        response = teacher_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/approve/",
            data={"comment": "Approved"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["status"] == "APPROVED"
        assert LeaveDecision.all_objects.filter(leave_application=student_leave).count() == 1
        assert AuditEvent.all_objects.filter(action_code="leave.approved").exists()

    def test_student_cannot_decide_leave(self, student_client, student_leave):
        response = student_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/approve/", data={}, format="json"
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_head_teacher_override_preserves_history(
        self, teacher_client, head_client, student_leave
    ):
        rejected = teacher_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/reject/",
            data={"comment": "Not enough evidence"},
            format="json",
        )
        assert rejected.status_code == status.HTTP_200_OK
        assert AuditEvent.all_objects.filter(action_code="leave.rejected").exists()
        override = head_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/approve/",
            data={"comment": "Override approved"},
            format="json",
        )
        assert override.status_code == status.HTTP_200_OK
        assert override.json()["status"] == "APPROVED"
        decisions = LeaveDecision.all_objects.filter(leave_application=student_leave).order_by(
            "created_at"
        )
        assert decisions.count() == 2
        assert decisions.last().is_override is True
        assert decisions.last().supersedes_decision_id == decisions.first().id

    def test_teacher_cannot_approve_own_leave(self, teacher_client, teacher_leave):
        response = teacher_client.post(
            f"/api/v1/leave-applications/{teacher_leave.id}/approve/", data={}, format="json"
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_head_teacher_approves_teacher_leave(self, head_client, teacher_leave):
        response = head_client.post(
            f"/api/v1/leave-applications/{teacher_leave.id}/approve/", data={}, format="json"
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["status"] == "APPROVED"


@pytest.mark.django_db
class TestLeaveWithdrawAndScope:
    def test_applicant_withdraws_pending(self, student_client, student_leave):
        response = student_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/withdraw/", data={}, format="json"
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["status"] == "WITHDRAWN"
        assert AuditEvent.all_objects.filter(action_code="leave.withdrawn").exists()

    def test_cannot_withdraw_after_decision(self, teacher_client, student_client, student_leave):
        teacher_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/approve/", data={}, format="json"
        )
        response = student_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/withdraw/", data={}, format="json"
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_student_sees_only_own_leave(
        self, student_client, other_student_user, other_student_profile, student_leave
    ):
        client = auth_client(student_client, other_student_user, student_leave.institution)
        response = client.get("/api/v1/leave-applications/")
        assert response.json()["count"] == 0

    def test_teacher_sees_own_and_recipient_requests(
        self, teacher_client, teacher_leave, student_leave
    ):
        response = teacher_client.get("/api/v1/leave-applications/")
        assert response.json()["count"] == 2

    def test_other_institution_cannot_read(self, other_client, student_leave):
        response = other_client.get(f"/api/v1/leave-applications/{student_leave.id}/")
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_history_endpoint(self, teacher_client, student_leave):
        teacher_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/approve/",
            data={"comment": "Approved"},
            format="json",
        )
        response = teacher_client.get(f"/api/v1/leave-applications/{student_leave.id}/history/")
        assert response.status_code == status.HTTP_200_OK
        assert len(response.json()["decisions"]) == 1

    def test_approval_does_not_alter_attendance(self, teacher_client, student_leave):
        from apps.attendance.models import AttendanceRecord

        teacher_client.post(
            f"/api/v1/leave-applications/{student_leave.id}/approve/", data={}, format="json"
        )
        assert AttendanceRecord.all_objects.count() == 0
