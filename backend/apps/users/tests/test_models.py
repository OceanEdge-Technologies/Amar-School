"""Tests for User and InstitutionMembership models."""

import pytest
from django.db import IntegrityError

from apps.institutions.models import Institution, InstitutionType
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)


@pytest.mark.django_db
class TestUserModel:
    def test_create_user_with_pin(self):
        user = User.objects.create_user(
            phone_number="01711000001",
            pin="5829",
            name="Rahim Ahmed",
        )
        assert user.id is not None
        assert user.phone_number == "+8801711000001"
        assert user.name == "Rahim Ahmed"
        assert user.status == UserStatus.ACTIVE
        assert user.is_active is True
        assert user.is_staff is False
        assert user.is_superuser is False

        # Verify plaintext PIN is never stored (AUTH-004)
        assert "5829" not in user.password
        assert user.check_pin("5829") is True
        assert user.check_pin("9999") is False
        assert str(user) == "Rahim Ahmed (+8801711000001)"

    def test_create_user_without_phone_fails(self):
        with pytest.raises(ValueError):
            User.objects.create_user(phone_number="", pin="5829")

    def test_create_user_duplicate_phone_fails(self):
        User.objects.create_user(phone_number="01711000002", pin="5829")
        with pytest.raises(IntegrityError):
            User.objects.create_user(phone_number="01711000002", pin="5829")

    def test_create_superuser(self):
        admin = User.objects.create_superuser(
            phone_number="01711000003",
            pin="9824",
            name="System Admin",
        )
        assert admin.is_staff is True
        assert admin.is_superuser is True
        assert admin.check_pin("9824") is True

    def test_create_superuser_without_pin_fails(self):
        with pytest.raises(ValueError):
            User.objects.create_superuser(phone_number="01711000004", pin=None)

    def test_create_superuser_accepts_password_kwarg_for_createsuperuser_command(self):
        admin = User.objects.create_superuser(
            phone_number="01711000005",
            name="CLI Superuser",
            password="947261",
        )
        assert admin.is_staff is True
        assert admin.is_superuser is True
        assert admin.check_pin("947261") is True


@pytest.mark.django_db
class TestInstitutionMembershipModel:
    @pytest.fixture(autouse=True)
    def setup(self):
        self.school = Institution.objects.create(
            name="Dhaka School",
            code="dhk-sch",
            institution_type=InstitutionType.SCHOOL,
        )
        self.user = User.objects.create_user(phone_number="01711000010", pin="5829")

    def test_create_membership(self):
        membership = InstitutionMembership.objects.create(
            institution=self.school,
            user=self.user,
            role=UserRole.TEACHER,
            status=MembershipStatus.ACTIVE,
            is_primary=True,
        )
        assert membership.id is not None
        assert membership.institution == self.school
        assert membership.user == self.user
        assert membership.role == UserRole.TEACHER
        assert membership.status == MembershipStatus.ACTIVE
        assert membership.is_active is True
        assert membership.is_primary is True
        assert self.school.code in str(membership) or str(self.school.id) in str(membership)

    def test_duplicate_membership_for_same_role_fails(self):
        InstitutionMembership.objects.create(
            institution=self.school,
            user=self.user,
            role=UserRole.STUDENT,
        )
        with pytest.raises(IntegrityError):
            InstitutionMembership.objects.create(
                institution=self.school,
                user=self.user,
                role=UserRole.STUDENT,
            )
