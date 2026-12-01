"""Attendance API, permission, correction and tenant tests (OCE-40)."""

from __future__ import annotations

import pytest
from rest_framework import status

from apps.attendance.models import AttendanceEvent, AttendanceRecord
from apps.common.audit.models import AuditEvent


def _bulk_payload(class_obj, period, enrollments, status_value="PRESENT"):
    return {
        "attendance_date": "2026-11-16",
        "class_id": str(class_obj.id),
        "period_id": str(period.id),
        "records": [
            {"enrollment_id": str(enrollment.id), "status": status_value}
            for enrollment in enrollments
        ],
    }


@pytest.mark.django_db
class TestAttendancePeriods:
    def test_head_teacher_creates_period(self, head_client):
        response = head_client.post(
            "/api/v1/attendance/periods/",
            data={
                "name": "Period 3",
                "period_number": 3,
                "start_time": "10:00",
                "end_time": "10:45",
            },
            format="json",
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["name"] == "Period 3"
        assert AuditEvent.all_objects.filter(action_code="attendance.period.created").exists()

        period_id = response.json()["id"]
        updated = head_client.patch(
            f"/api/v1/attendance/periods/{period_id}/",
            data={"name": "Period 3 Updated"},
            format="json",
        )
        assert updated.status_code == status.HTTP_200_OK
        assert updated.json()["name"] == "Period 3 Updated"
        assert AuditEvent.all_objects.filter(action_code="attendance.period.updated").exists()

    def test_teacher_cannot_create_period(self, teacher_client):
        response = teacher_client.post(
            "/api/v1/attendance/periods/",
            data={"name": "Period 4", "start_time": "11:00", "end_time": "11:45"},
            format="json",
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_duplicate_period_name_is_rejected(self, head_client, period_morning):
        response = head_client.post(
            "/api/v1/attendance/periods/",
            data={"name": "Period 1", "start_time": "12:00", "end_time": "12:45"},
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_head_deletes_unused_period(self, head_client, period_second):
        response = head_client.delete(f"/api/v1/attendance/periods/{period_second.id}/")
        assert response.status_code == status.HTTP_204_NO_CONTENT
        from apps.attendance.models import AttendancePeriod

        assert not AttendancePeriod.all_objects.filter(id=period_second.id).exists()
        assert AuditEvent.all_objects.filter(action_code="attendance.period.deleted").exists()

    def test_teacher_cannot_delete_period(self, teacher_client, period_second):
        response = teacher_client.delete(f"/api/v1/attendance/periods/{period_second.id}/")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_delete_period_blocked_by_timetable_entry(
        self,
        head_client,
        period_morning,
        institution_school,
        academic_year,
        class_ten,
        head_teacher,
    ):
        from apps.academic.models import Subject
        from apps.institutions.context import tenant_context
        from apps.timetables.models import TimetableAssignment, Weekday
        from apps.users.models import InstitutionMembership

        with tenant_context(institution_school.id):
            subject = Subject.objects.create(institution=institution_school, name="Mathematics")
            membership = InstitutionMembership.all_objects.get(
                user=head_teacher, institution=institution_school
            )
            TimetableAssignment.objects.create(
                institution=institution_school,
                academic_year=academic_year,
                academic_class=class_ten,
                subject=subject,
                teacher_membership=membership,
                period=period_morning,
                weekday=Weekday.MONDAY,
            )

        response = head_client.delete(f"/api/v1/attendance/periods/{period_morning.id}/")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert "timetable" in str(response.json()).lower()

    def test_delete_period_blocked_by_attendance_record(
        self, head_client, class_ten, period_morning, enrollment_one, enrollment_two
    ):
        response = head_client.post(
            "/api/v1/attendance/bulk/",
            data=_bulk_payload(class_ten, period_morning, [enrollment_one, enrollment_two]),
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK

        delete_response = head_client.delete(f"/api/v1/attendance/periods/{period_morning.id}/")
        assert delete_response.status_code == status.HTTP_400_BAD_REQUEST
        assert "attendance" in str(delete_response.json()).lower()


@pytest.mark.django_db
class TestBulkAttendance:
    def test_teacher_records_attendance(
        self, teacher_client, class_ten, period_morning, enrollment_one, enrollment_two
    ):
        response = teacher_client.post(
            "/api/v1/attendance/bulk/",
            data=_bulk_payload(class_ten, period_morning, [enrollment_one, enrollment_two]),
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json() == {
            "created": 2,
            "updated": 0,
            "unchanged": 0,
            "rejected": 0,
        }
        assert AttendanceRecord.all_objects.count() == 2
        assert AttendanceEvent.all_objects.filter(event_type="RECORDED").count() == 2
        assert AuditEvent.all_objects.filter(action_code="attendance.bulk_recorded").exists()

    def test_resubmission_is_idempotent(
        self, teacher_client, class_ten, period_morning, enrollment_one
    ):
        payload = _bulk_payload(class_ten, period_morning, [enrollment_one])
        teacher_client.post("/api/v1/attendance/bulk/", data=payload, format="json")
        second = teacher_client.post("/api/v1/attendance/bulk/", data=payload, format="json")
        assert second.json()["created"] == 0
        assert second.json()["unchanged"] == 1
        assert AttendanceRecord.all_objects.count() == 1

    def test_correction_through_bulk_preserves_history(
        self, teacher_client, class_ten, period_morning, enrollment_one
    ):
        teacher_client.post(
            "/api/v1/attendance/bulk/",
            data=_bulk_payload(class_ten, period_morning, [enrollment_one]),
            format="json",
        )
        payload = _bulk_payload(class_ten, period_morning, [enrollment_one], "ABSENT")
        payload["correction_reason"] = "Marked absent after verification"
        response = teacher_client.post("/api/v1/attendance/bulk/", data=payload, format="json")
        assert response.json()["updated"] == 1

        record = AttendanceRecord.all_objects.get(enrollment=enrollment_one)
        assert record.status == "ABSENT"
        assert record.correction_reason == "Marked absent after verification"
        events = AttendanceEvent.all_objects.filter(attendance_record=record)
        assert events.count() == 2
        assert events.last().old_status == "PRESENT"
        assert events.last().new_status == "ABSENT"

    def test_holiday_rejects_recording(
        self, teacher_client, class_ten, period_morning, enrollment_one, holiday
    ):
        payload = _bulk_payload(class_ten, period_morning, [enrollment_one])
        payload["attendance_date"] = "2026-12-21"
        response = teacher_client.post("/api/v1/attendance/bulk/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_enrollment_from_other_class_rejected(
        self, teacher_client, class_ten, period_morning, enrollment_nine
    ):
        response = teacher_client.post(
            "/api/v1/attendance/bulk/",
            data=_bulk_payload(class_ten, period_morning, [enrollment_nine]),
            format="json",
        )
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_duplicate_enrollment_rows_rejected(
        self, teacher_client, class_ten, period_morning, enrollment_one
    ):
        payload = _bulk_payload(class_ten, period_morning, [enrollment_one, enrollment_one])
        response = teacher_client.post("/api/v1/attendance/bulk/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_students_and_staff_cannot_record(
        self, student_client, staff_client, class_ten, period_morning, enrollment_one
    ):
        for client in (student_client, staff_client):
            response = client.post(
                "/api/v1/attendance/bulk/",
                data=_bulk_payload(class_ten, period_morning, [enrollment_one]),
                format="json",
            )
            assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_cross_tenant_class_is_rejected(
        self, other_client, class_ten, period_morning, other_enrollment
    ):
        payload = {
            "attendance_date": "2026-11-16",
            "class_id": str(class_ten.id),
            "period_id": str(period_morning.id),
            "records": [{"enrollment_id": str(other_enrollment.id), "status": "PRESENT"}],
        }
        response = other_client.post("/api/v1/attendance/bulk/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
class TestAttendanceReadAndCorrection:
    def _record(self, client, class_obj, period, enrollment, status_value="PRESENT"):
        return client.post(
            "/api/v1/attendance/bulk/",
            data=_bulk_payload(class_obj, period, [enrollment], status_value),
            format="json",
        )

    def test_list_filters_and_detail(
        self, teacher_client, class_ten, period_morning, enrollment_one
    ):
        self._record(teacher_client, class_ten, period_morning, enrollment_one)
        listed = teacher_client.get("/api/v1/attendance/?date=2026-11-16&status=PRESENT")
        assert listed.json()["count"] == 1
        record_id = listed.json()["results"][0]["id"]

        detail = teacher_client.get(f"/api/v1/attendance/{record_id}/")
        assert detail.status_code == status.HTTP_200_OK
        assert len(detail.json()["events"]) == 1

    def test_student_sees_only_own_records(
        self,
        teacher_client,
        student_client,
        class_ten,
        period_morning,
        enrollment_one,
        enrollment_two,
    ):
        self._record(teacher_client, class_ten, period_morning, enrollment_one)
        self._record(teacher_client, class_ten, period_morning, enrollment_two)

        response = student_client.get("/api/v1/attendance/")
        assert response.json()["count"] == 1
        assert response.json()["results"][0]["student_name"] == "Student Tanvir"

    def test_single_correction(self, teacher_client, class_ten, period_morning, enrollment_one):
        self._record(teacher_client, class_ten, period_morning, enrollment_one)
        record = AttendanceRecord.all_objects.get(enrollment=enrollment_one)
        response = teacher_client.patch(
            f"/api/v1/attendance/{record.id}/",
            data={"status": "APPROVED_LEAVE", "correction_reason": "Approved leave"},
            format="json",
        )
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["status"] == "APPROVED_LEAVE"
        assert AuditEvent.all_objects.filter(action_code="attendance.corrected").exists()

    def test_approved_leave_is_distinct_from_absent(
        self, teacher_client, class_ten, period_morning, enrollment_one
    ):
        self._record(teacher_client, class_ten, period_morning, enrollment_one, "APPROVED_LEAVE")
        record = AttendanceRecord.all_objects.get(enrollment=enrollment_one)
        assert record.status == "APPROVED_LEAVE"
        summary = teacher_client.get(f"/api/v1/attendance/summary/?class_id={class_ten.id}")
        assert summary.json()["results"][0]["approved_leave"] == 1
        assert summary.json()["results"][0]["absent"] == 0

    def test_student_cannot_correct(
        self, teacher_client, student_client, class_ten, period_morning, enrollment_one
    ):
        self._record(teacher_client, class_ten, period_morning, enrollment_one)
        record = AttendanceRecord.all_objects.get(enrollment=enrollment_one)
        response = student_client.patch(
            f"/api/v1/attendance/{record.id}/", data={"status": "PRESENT"}, format="json"
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_cross_tenant_detail_404(
        self, teacher_client, other_client, class_ten, period_morning, enrollment_one
    ):
        self._record(teacher_client, class_ten, period_morning, enrollment_one)
        record = AttendanceRecord.all_objects.get(enrollment=enrollment_one)
        assert (
            other_client.get(f"/api/v1/attendance/{record.id}/").status_code
            == status.HTTP_404_NOT_FOUND
        )

    def test_student_summary_endpoint(
        self,
        teacher_client,
        student_client,
        class_ten,
        period_morning,
        enrollment_one,
        student_profile,
    ):
        self._record(teacher_client, class_ten, period_morning, enrollment_one, "ABSENT")
        response = student_client.get(f"/api/v1/students/{student_profile.id}/attendance-summary/")
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["results"][0]["absent"] == 1
        assert response.json()["results"][0]["attendance_percentage"] == 0.0

    def test_date_outside_academic_year_rejected(
        self, teacher_client, class_ten, period_morning, enrollment_one
    ):
        payload = _bulk_payload(class_ten, period_morning, [enrollment_one])
        payload["attendance_date"] = "2027-02-01"
        response = teacher_client.post("/api/v1/attendance/bulk/", data=payload, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
