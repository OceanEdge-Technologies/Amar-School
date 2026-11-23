"""Seed reproducible load-test data for staging/performance runs (OCE-84).

Never run this against production. The command only creates/replaces an
institution whose code starts with ``loadtest-``.
"""

from __future__ import annotations

import datetime

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.academic.constants import AcademicYearStatus, ClassType, EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment
from apps.attendance.models import AttendancePeriod, AttendanceRecord
from apps.institutions.models import Institution, InstitutionType
from apps.students.services import StudentService
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole, UserStatus
from apps.users.services import add_institution_membership


class Command(BaseCommand):
    help = "Seed a representative load-test tenant and dataset (never production)."

    def add_arguments(self, parser):
        parser.add_argument("--code", default="loadtest-school")
        parser.add_argument("--students", type=int, default=50)
        parser.add_argument("--classes", type=int, default=1)
        parser.add_argument("--periods", type=int, default=6)
        parser.add_argument("--days", type=int, default=10)
        parser.add_argument("--reset", action="store_true")
        parser.add_argument("--confirm-reset", action="store_true")

    def handle(self, *args, **options):
        code = options["code"].strip().lower()
        if not code.startswith("loadtest-"):
            raise CommandError("Institution code must start with 'loadtest-'.")
        if options["reset"] and not options["confirm_reset"]:
            raise CommandError("--reset requires --confirm-reset.")

        with transaction.atomic():
            if options["reset"]:
                Institution.objects.filter(code=code).delete()

            institution, _ = Institution.objects.get_or_create(
                code=code,
                defaults={
                    "name": "Load Test School",
                    "institution_type": InstitutionType.SCHOOL,
                    "settings": {"plan": "PREMIUM"},
                },
            )
            head = self._user("+8801700100001", "Load Test Head")
            teacher = self._user("+8801700100002", "Load Test Teacher")
            staff = self._user("+8801700100003", "Load Test Staff")
            for user, role in (
                (head, UserRole.HEAD_TEACHER),
                (teacher, UserRole.TEACHER),
                (staff, UserRole.AUTHORIZED_STAFF),
            ):
                self._membership(user, institution, role)

            year = AcademicYear.all_objects.filter(institution=institution, is_active=True).first()
            if year is None:
                year = AcademicYear.all_objects.create(
                    institution=institution,
                    name="Load Test 2026",
                    code="LT-2026",
                    start_date=datetime.date(2026, 1, 1),
                    end_date=datetime.date(2026, 12, 31),
                    status=AcademicYearStatus.ACTIVE,
                    is_active=True,
                )

            periods = []
            for number in range(1, options["periods"] + 1):
                period, _ = AttendancePeriod.all_objects.get_or_create(
                    institution=institution,
                    period_number=number,
                    defaults={
                        "name": f"Period {number}",
                        "start_time": datetime.time(8 + number - 1, 0),
                        "end_time": datetime.time(8 + number - 1, 45),
                        "is_active": True,
                    },
                )
                periods.append(period)

            classes = []
            for index in range(1, options["classes"] + 1):
                academic_class, _ = AcademicClass.all_objects.get_or_create(
                    institution=institution,
                    code=f"LT-C{index}",
                    defaults={
                        "name": f"Load Test Class {index}",
                        "class_type": ClassType.CLASS_GRADE,
                        "academic_year": year,
                        "sort_order": index,
                    },
                )
                classes.append(academic_class)

            membership = InstitutionMembership.all_objects.get(institution=institution, user=head)
            today = timezone.localdate()
            students = 0
            for index in range(1, options["students"] + 1):
                student_id = f"LT-ST-{index:05d}"
                if Enrollment.all_objects.filter(
                    institution=institution, student__student_profiles__student_id=student_id
                ).exists():
                    continue
                academic_class = classes[(index - 1) % len(classes)]
                student = StudentService.create_student(
                    institution=institution,
                    student_id=student_id,
                    name_bn=f"লোড শিক্ষার্থী {index}",
                    name_en=f"Load Student {index}",
                    class_grade_id=str(academic_class.id),
                    academic_year_id=str(year.id),
                    guardian_name=f"Load Guardian {index}",
                    guardian_phone=f"+88018{index:08d}",
                    actor_user=head,
                    actor_membership=membership,
                )
                students += 1
                enrollment = Enrollment.all_objects.filter(
                    institution=institution, student=student.user, status=EnrollmentStatus.ACTIVE
                ).first()
                if not enrollment:
                    continue
                for day in range(options["days"]):
                    attendance_date = today - datetime.timedelta(days=day + 1)
                    status = ("PRESENT", "PRESENT", "ABSENT", "APPROVED_LEAVE")[day % 4]
                    AttendanceRecord.all_objects.get_or_create(
                        institution=institution,
                        enrollment=enrollment,
                        attendance_date=attendance_date,
                        period=periods[0],
                        defaults={
                            "status": status,
                            "recorded_by_membership": membership,
                        },
                    )

        self.stdout.write(
            self.style.SUCCESS(
                f"Load-test data ready for {code}: {students} new students, "
                f"{len(classes)} classes, {len(periods)} periods, {options['days']} days."
            )
        )

    @staticmethod
    def _user(phone: str, name: str) -> User:
        user = User.objects.filter(phone_number=phone).first()
        if user:
            return user
        return User.objects.create_user(
            phone_number=phone,
            pin="246810",
            name=name,
            status=UserStatus.ACTIVE,
        )

    @staticmethod
    def _membership(user: User, institution: Institution, role: str) -> None:
        if not InstitutionMembership.all_objects.filter(
            institution=institution, user=user, role=role
        ).exists():
            add_institution_membership(
                user=user,
                institution=institution,
                role=role,
                status=MembershipStatus.ACTIVE,
            )
