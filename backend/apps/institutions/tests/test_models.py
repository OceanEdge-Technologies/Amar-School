"""Tests for Institution tenant models (TEN-001, TEN-002, TEN-003)."""

import pytest
from django.db import IntegrityError

from apps.institutions.models import Institution, InstitutionStatus, InstitutionType


@pytest.mark.django_db
class TestInstitutionModel:
    def test_create_school_institution(self):
        institution = Institution.objects.create(
            name="Dhaka Model High School",
            code="dmhs-01",
            institution_type=InstitutionType.SCHOOL,
            contact_phone="+8801711000001",
            contact_email="info@dmhs.edu.bd",
            address="Dhaka, Bangladesh",
            settings={"academic_year_start": "01-01"},
        )
        assert institution.id is not None
        assert institution.name == "Dhaka Model High School"
        assert institution.code == "dmhs-01"
        assert institution.institution_type == InstitutionType.SCHOOL
        assert institution.status == InstitutionStatus.ACTIVE
        assert institution.settings == {"academic_year_start": "01-01"}
        assert str(institution) == "Dhaka Model High School (dmhs-01) - School"

    def test_create_coaching_center_institution(self):
        coaching = Institution.objects.create(
            name="Icon Coaching Center",
            code="icon-cc",
            institution_type=InstitutionType.COACHING_CENTER,
            status=InstitutionStatus.ACTIVE,
        )
        assert coaching.institution_type == InstitutionType.COACHING_CENTER
        assert str(coaching) == "Icon Coaching Center (icon-cc) - Coaching Center"

    def test_institution_code_unique_constraint(self):
        Institution.objects.create(
            name="School A",
            code="unique-code",
        )
        with pytest.raises(IntegrityError):
            Institution.objects.create(
                name="School B",
                code="unique-code",
            )

    def test_table_name_is_institutions(self):
        # PRD TEN-002: The tenant table is institutions.
        assert Institution._meta.db_table == "institutions"

    def test_institution_serializer_invalid_code(self):
        from apps.institutions.serializers import InstitutionSerializer

        serializer = InstitutionSerializer(data={"name": "Bad Code", "code": "bad_code!"})
        assert not serializer.is_valid()
        assert "code" in serializer.errors
