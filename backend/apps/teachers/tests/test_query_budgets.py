import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.teachers.services import TeacherService
from apps.teachers.tests.conftest import auth_client


@pytest.mark.django_db
def test_teacher_directory_query_budget(api_client, head_teacher, institution_school):
    for index in range(20):
        TeacherService.create_teacher(
            institution=institution_school,
            name_bn=f"শিক্ষক {index}",
            name_en=f"Teacher {index}",
            phone_number=f"+88019{index:08d}",
        )
    client = auth_client(api_client, head_teacher, institution_school)
    with CaptureQueriesContext(connection) as queries:
        response = client.get("/api/v1/teachers/?limit=50")
    assert response.status_code == 200
    assert len(queries) <= 12
