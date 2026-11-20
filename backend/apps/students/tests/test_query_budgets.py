import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.students.services import StudentService
from apps.students.tests.conftest import auth_client


@pytest.mark.django_db
def test_measure_student_list_queries(
    api_client, head_teacher, institution_school, class_grade_9, academic_year_2026
):
    academic_year_2026.is_active = True
    academic_year_2026.save(update_fields=["is_active"])
    for index in range(20):
        StudentService.create_student(
            institution=institution_school,
            student_id=f"Q-{index:03d}",
            name_en=f"Query Student {index}",
            class_grade_id=str(class_grade_9.id),
            academic_year_id=str(academic_year_2026.id),
            guardian_name=f"Guardian {index}",
            guardian_phone=f"+88018{index:08d}",
        )
    client = auth_client(api_client, head_teacher, institution_school)
    with CaptureQueriesContext(connection) as queries:
        response = client.get("/api/v1/students/?limit=50")
    assert response.status_code == 200
    assert len(queries) <= 15
