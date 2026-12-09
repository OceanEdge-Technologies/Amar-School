"""Tests for Django Admin visibility of tenant-scoped records and force-delete action."""

import datetime

from django.contrib.admin.sites import AdminSite
from django.test import RequestFactory, TestCase

from apps.academic.models import AcademicClass, AcademicYear, Subject
from apps.institutions.models import Institution, InstitutionType
from apps.notes.models import Note, NoteContentType
from apps.users.admin import AmarUserAdmin
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole


class DjangoAdminTenantAccessTests(TestCase):
    """Ensure superusers can inspect and delete tenant-scoped records in Django Admin."""

    def setUp(self):
        self.superuser = User.objects.create_superuser(
            phone_number="01856669532",
            pin="246810",
            name="Admin",
        )
        self.school = Institution.objects.create(
            name="Admin Test School",
            code="admin-test-school",
            institution_type=InstitutionType.SCHOOL,
        )
        self.teacher_user = User.objects.create_user(
            phone_number="01711000088",
            pin="246810",
            name="Note Author",
        )
        self.membership = InstitutionMembership.all_objects.create(
            institution=self.school,
            user=self.teacher_user,
            role=UserRole.HEAD_TEACHER,
            status=MembershipStatus.ACTIVE,
        )
        year = AcademicYear.all_objects.create(
            institution=self.school,
            name="2026",
            code="ay-2026",
            start_date=datetime.date(2026, 1, 1),
            end_date=datetime.date(2026, 12, 31),
            is_active=True,
        )
        academic_class = AcademicClass.all_objects.create(
            institution=self.school,
            academic_year=year,
            name="Class 8",
            code="c8",
        )
        subject = Subject.all_objects.create(
            institution=self.school,
            name="Bangla",
            code="BN-8",
        )
        self.note = Note.all_objects.create(
            institution=self.school,
            academic_class=academic_class,
            subject=subject,
            created_by_membership=self.membership,
            title="ট",
            content_type=NoteContentType.TEXT,
            text_content="Sample note",
        )

    def test_superuser_can_open_tenant_note_in_admin(self):
        from apps.users.admin import TenantModelAdmin

        note_admin = TenantModelAdmin(Note, AdminSite())
        req = RequestFactory().get(f"/admin/notes/note/{self.note.id}/change/")
        req.user = self.superuser

        # Before TenantAdminMixin, Note.objects returned empty without tenant_context.
        self.assertEqual(Note.objects.count(), 0)
        self.assertEqual(note_admin.get_queryset(req).count(), 1)
        resolved = note_admin.get_object(req, str(self.note.id))
        self.assertIsNotNone(resolved)
        self.assertEqual(resolved.title, "ট")

    def test_force_delete_users_action_deletes_user_with_protected_note(self):
        user_admin = AmarUserAdmin(User, AdminSite())
        req = RequestFactory().post("/admin/users/user/")
        req.user = self.superuser
        # Attach message storage stub via Django session middleware pattern
        from django.contrib.messages.storage.fallback import FallbackStorage

        req.session = {}
        req._messages = FallbackStorage(req)

        user_admin.force_delete_users(req, User.objects.filter(id=self.teacher_user.id))

        self.assertFalse(User.objects.filter(id=self.teacher_user.id).exists())
        self.assertFalse(Note.all_objects.filter(id=self.note.id).exists())
        self.assertTrue(User.objects.filter(id=self.superuser.id).exists())
