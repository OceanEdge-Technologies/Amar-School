"""Tests for user account and membership service layer."""

import pytest
from django.core.exceptions import ValidationError

from apps.institutions.models import Institution
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    UserRole,
    UserStatus,
)
from apps.users.services import (
    add_institution_membership,
    change_pin,
    register_user,
    reset_pin,
    update_account_status,
    update_membership_status,
)


@pytest.mark.django_db
class TestUserServices:
    def test_register_user_success(self):
        user = register_user(
            phone_number="01811000001",
            pin="6821",
            name="Fatima Begum",
        )
        assert user.phone_number == "+8801811000001"
        assert user.check_pin("6821") is True

    def test_register_duplicate_phone_raises_error(self):
        register_user(phone_number="01811000002", pin="6821")
        with pytest.raises(ValidationError):
            register_user(phone_number="01811000002", pin="6821")

    def test_change_pin_success(self):
        user = register_user(phone_number="01811000003", pin="6821")
        change_pin(user=user, old_pin="6821", new_pin="9182")
        assert user.check_pin("9182") is True
        assert user.check_pin("6821") is False

    def test_change_pin_wrong_old_pin_fails(self):
        user = register_user(phone_number="01811000004", pin="6821")
        with pytest.raises(ValidationError, match="Current PIN is incorrect"):
            change_pin(user=user, old_pin="0000", new_pin="9182")

    def test_change_pin_same_pin_fails(self):
        user = register_user(phone_number="01811000005", pin="6821")
        with pytest.raises(ValidationError, match="New PIN must be different"):
            change_pin(user=user, old_pin="6821", new_pin="6821")

    def test_reset_pin_success(self):
        user = register_user(phone_number="01811000006", pin="6821")
        reset_pin(user=user, new_pin="5829")
        assert user.check_pin("5829") is True

    def test_update_account_status(self):
        user = register_user(phone_number="01811000007", pin="6821")
        assert user.status == UserStatus.ACTIVE
        assert user.is_active is True

        user = update_account_status(user, UserStatus.SUSPENDED)
        assert user.status == UserStatus.SUSPENDED
        assert user.is_active is False

        # Invalid status
        with pytest.raises(ValidationError):
            update_account_status(user, "NON_EXISTENT_STATUS")


@pytest.mark.django_db
class TestMembershipServices:
    @pytest.fixture(autouse=True)
    def setup(self):
        self.school1 = Institution.objects.create(name="School 1", code="sch-1")
        self.school2 = Institution.objects.create(name="School 2", code="sch-2")
        self.user = register_user(phone_number="01911000001", pin="6821")

    def test_add_membership_success(self):
        membership = add_institution_membership(
            user=self.user,
            institution=self.school1,
            role=UserRole.HEAD_TEACHER,
            is_primary=True,
        )
        assert membership.institution == self.school1
        assert membership.user == self.user
        assert membership.role == UserRole.HEAD_TEACHER
        assert membership.is_primary is True

    def test_multiple_institution_memberships_for_one_user(self):
        # PRD 3.3: A person may belong to more than one institution
        m1 = add_institution_membership(
            user=self.user,
            institution=self.school1,
            role=UserRole.TEACHER,
            is_primary=True,
        )
        m2 = add_institution_membership(
            user=self.user,
            institution=self.school2,
            role=UserRole.COACHING_DIRECTOR,
            is_primary=False,
        )
        assert m1.institution_id != m2.institution_id
        # Explicit unscoped query across institutions
        assert self.user.memberships.unscoped().count() == 2
        assert InstitutionMembership.all_objects.filter(user=self.user).count() == 2

        # Within tenant scopes
        from apps.institutions.context import tenant_context

        with tenant_context(self.school1.id):
            assert self.user.memberships.count() == 1
        with tenant_context(self.school2.id):
            assert self.user.memberships.count() == 1

    def test_add_duplicate_membership_fails(self):
        add_institution_membership(
            user=self.user,
            institution=self.school1,
            role=UserRole.STUDENT,
        )
        with pytest.raises(ValidationError, match="already has a STUDENT membership"):
            add_institution_membership(
                user=self.user,
                institution=self.school1,
                role=UserRole.STUDENT,
            )

    def test_update_membership_status(self):
        membership = add_institution_membership(
            user=self.user,
            institution=self.school1,
            role=UserRole.AUTHORIZED_STAFF,
        )
        assert membership.status == MembershipStatus.ACTIVE

        membership = update_membership_status(membership, MembershipStatus.SUSPENDED)
        assert membership.status == MembershipStatus.SUSPENDED

        with pytest.raises(ValidationError):
            update_membership_status(membership, "INVALID_STATUS")
