"""Seed a complete, reproducible demo tenant for UI walkthroughs (local/UAT only).

Creates one school tenant (``demo-school``) with:

* Head Teacher, Teacher, Authorized Staff and Student login accounts (PIN ``246810``).
* One pending teacher registration for the Head Teacher approval workflow.
* Academic year, classes, subjects, teacher profiles and subject assignments.
* Enrolled students, guardian contacts, attendance history and a weekly timetable.
* Published, draft and submitted exams with marks.
* Pending/approved leave requests, class notes, feedback and quality observations.

The command is idempotent. Use ``--reset`` to remove and recreate the demo tenant.

Never run this against production.
"""

from __future__ import annotations

import datetime
from decimal import Decimal

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.academic.constants import AcademicYearStatus, ClassType, EnrollmentStatus
from apps.academic.models import AcademicClass, AcademicYear, Enrollment, Subject
from apps.attendance.constants import AttendanceStatus
from apps.attendance.models import AttendancePeriod, AttendanceRecord
from apps.exams.models import Exam, ExamMark, ExamMarkEntryStatus, ExamStatus, ExamType
from apps.feedback.models import (
    ClassQualityObservation,
    FeedbackModerationStatus,
    TeacherFeedback,
)
from apps.institutions.models import Institution, InstitutionType
from apps.leaves.models import (
    LeaveApplicantType,
    LeaveApplication,
    LeaveDecision,
    LeaveDecisionType,
    LeaveRecipient,
    LeaveStatus,
)
from apps.notes.constants import NoteContentType, NoteVisibility
from apps.notes.models import Note
from apps.students.models import StudentProfile
from apps.students.services import StudentService
from apps.teachers.models import TeacherProfile, TeacherSubjectAssignment
from apps.timetables.models import TimetableAssignment, Weekday
from apps.users.models import (
    InstitutionMembership,
    MembershipStatus,
    User,
    UserRole,
    UserStatus,
)
from apps.users.validators import normalize_phone_number

DEMO_CODE = "demo-school"
DEMO_PIN = "246810"

ACCOUNTS = {
    "head": {
        "phone": "01711000001",
        "name": "মাওলানা রফিকুল ইসলাম",
        "role": UserRole.HEAD_TEACHER,
        "designation": "প্রধান শিক্ষক",
    },
    "teacher": {
        "phone": "01711000002",
        "name": "আহমেদ জিয়া",
        "role": UserRole.TEACHER,
        "designation": "সহকারী শিক্ষক (গণিত)",
    },
    "teacher2": {
        "phone": "01711000005",
        "name": "নাসরিন সুলতানা",
        "role": UserRole.TEACHER,
        "designation": "সহকারী শিক্ষক (বাংলা ও ইংরেজি)",
    },
    "staff": {
        "phone": "01711000003",
        "name": "বিল্লাল হোসেন",
        "role": UserRole.AUTHORIZED_STAFF,
        "designation": "প্রধান সহকারী",
    },
    "student": {
        "phone": "01711000004",
        "name": "সাকিব হাসান",
        "role": UserRole.STUDENT,
        "designation": "",
    },
    "pending": {
        "phone": "01711000099",
        "name": "রুমানা আক্তার (অপেক্ষমাণ শিক্ষক)",
        "role": UserRole.TEACHER,
        "designation": "সহকারী শিক্ষক (বিজ্ঞান)",
    },
}


class Command(BaseCommand):
    help = "Seed a complete demo school tenant and role accounts for UI walkthroughs."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete and recreate the demo tenant before seeding.",
        )

    def handle(self, *args, **options):
        if options["reset"]:
            self._reset()

        with transaction.atomic():
            institution = self._institution()
            memberships = self._accounts(institution)
            year, next_year = self._academic_years(institution)
            classes = self._classes(institution, year)
            subjects = self._subjects(institution)
            self._teachers(institution, memberships, subjects)
            students = self._students(institution, year, classes, memberships)
            self._attendance(institution, students, memberships)
            self._timetable(institution, year, classes["10"], subjects, memberships)
            self._exams(institution, year, classes, subjects, students, memberships)
            self._leaves(institution, students, memberships)
            self._notes(institution, classes, subjects, memberships)
            self._feedback(institution, year, classes, subjects, students, memberships)
            self._next_year(institution, next_year)

        self.stdout.write(self.style.SUCCESS("Demo data ready for institution 'demo-school'."))
        self.stdout.write("")
        self.stdout.write("  Role             Phone          PIN")
        self.stdout.write("  ---------------- -------------- --------")
        for key in ("head", "teacher", "staff", "student"):
            account = ACCOUNTS[key]
            self.stdout.write(f"  {key:<16} {account['phone']:<14} {DEMO_PIN}")
        self.stdout.write(
            f"  {'pending teacher':<16} {ACCOUNTS['pending']['phone']:<14} {DEMO_PIN}"
            "  (approve first)"
        )
        self.stdout.write("")
        self.stdout.write("  Frontend: http://localhost:3000/login")
        self.stdout.write("  Reset:    python manage.py seed_demo_data --reset")

    # ------------------------------------------------------------------
    # Reset
    # ------------------------------------------------------------------

    def _reset(self) -> None:
        """Wipe the local database before reseeding.

        The demo tenant has many PROTECT foreign keys, so a tenant-only delete is
        not safe. This command is local/UAT-only; use the database drop-and-migrate
        procedure if other local tenants must be preserved.
        """
        call_command("flush", interactive=False, verbosity=0)
        self.stdout.write(
            self.style.WARNING("Flushed the local database before reseeding demo data.")
        )

    # ------------------------------------------------------------------
    # Tenant and accounts
    # ------------------------------------------------------------------

    def _institution(self) -> Institution:
        institution, _ = Institution.objects.update_or_create(
            code=DEMO_CODE,
            defaults={
                "name": "মিরপুর আদর্শ উচ্চ বিদ্যালয় (ডেমো)",
                "institution_type": InstitutionType.SCHOOL,
                "contact_phone": "01711000001",
                "contact_email": "info@adarsha-demo.edu.bd",
                "address": "মিরপুর ১০, ঢাকা ১২১৬",
                "settings": {"plan": "PREMIUM"},
            },
        )
        return institution

    def _accounts(self, institution: Institution) -> dict[str, InstitutionMembership]:
        memberships: dict[str, InstitutionMembership] = {}
        for key, account in ACCOUNTS.items():
            phone = normalize_phone_number(account["phone"])
            is_pending = key == "pending"
            user = User.objects.filter(phone_number=phone).first()
            if user is None:
                user = User(phone_number=phone, name=account["name"])
            user.name = account["name"]
            user.status = UserStatus.PENDING if is_pending else UserStatus.ACTIVE
            user.is_active = not is_pending
            user.set_pin(DEMO_PIN)
            user.save()

            membership, _ = InstitutionMembership.all_objects.update_or_create(
                institution=institution,
                user=user,
                role=account["role"],
                defaults={
                    "status": MembershipStatus.PENDING if is_pending else MembershipStatus.ACTIVE,
                    "is_primary": True,
                },
            )
            memberships[key] = membership
        return memberships

    # ------------------------------------------------------------------
    # Academic structure
    # ------------------------------------------------------------------

    def _academic_years(self, institution: Institution) -> tuple[AcademicYear, AcademicYear]:
        year, _ = AcademicYear.all_objects.update_or_create(
            institution=institution,
            code="AY-2026",
            defaults={
                "name": "২০২৬ শিক্ষাবর্ষ",
                "start_date": datetime.date(2026, 1, 1),
                "end_date": datetime.date(2026, 12, 31),
                "status": AcademicYearStatus.ACTIVE,
                "is_active": True,
                "description": "ডেমো শিক্ষাবর্ষ",
            },
        )
        next_year, _ = AcademicYear.all_objects.update_or_create(
            institution=institution,
            code="AY-2027",
            defaults={
                "name": "২০২৭ শিক্ষাবর্ষ",
                "start_date": datetime.date(2027, 1, 1),
                "end_date": datetime.date(2027, 12, 31),
                "status": AcademicYearStatus.PLANNED,
                "is_active": False,
                "description": "প্রমোশন পরীক্ষার জন্য পরিকল্পিত",
            },
        )
        return year, next_year

    def _classes(self, institution: Institution, year: AcademicYear) -> dict[str, AcademicClass]:
        specs = (
            ("08", "৮ম শ্রেণি", "C08", 8, 60),
            ("09", "৯ম শ্রেণি", "C09", 9, 60),
            ("10", "১০ম শ্রেণি", "C10", 10, 60),
        )
        classes: dict[str, AcademicClass] = {}
        for key, name, code, order, capacity in specs:
            academic_class, _ = AcademicClass.all_objects.update_or_create(
                institution=institution,
                code=code,
                defaults={
                    "name": name,
                    "class_type": ClassType.CLASS_GRADE,
                    "academic_year": year,
                    "sort_order": order,
                    "is_active": True,
                    "capacity": capacity,
                    "description": f"কক্ষ {100 + order}",
                },
            )
            classes[key] = academic_class
        return classes

    def _subjects(self, institution: Institution) -> dict[str, Subject]:
        specs = (
            ("bangla", "বাংলা", "BAN"),
            ("english", "ইংরেজি", "ENG"),
            ("math", "গণিত", "MAT"),
            ("science", "বিজ্ঞান", "SCI"),
            ("ict", "তথ্য ও যোগাযোগ প্রযুক্তি", "ICT"),
        )
        subjects: dict[str, Subject] = {}
        for key, name, code in specs:
            subject, _ = Subject.all_objects.update_or_create(
                institution=institution,
                code=code,
                defaults={"name": name, "is_active": True},
            )
            subjects[key] = subject
        return subjects

    def _teachers(
        self,
        institution: Institution,
        memberships: dict[str, InstitutionMembership],
        subjects: dict[str, Subject],
    ) -> None:
        assignments = {
            "head": ("ict",),
            "teacher": ("math", "science"),
            "teacher2": ("bangla", "english"),
        }
        for key, subject_keys in assignments.items():
            account = ACCOUNTS[key]
            membership = memberships[key]
            TeacherProfile.all_objects.update_or_create(
                institution=institution,
                membership=membership,
                defaults={
                    "name_bn": account["name"],
                    "name_en": {
                        "head": "Maulana Rafiqul Islam",
                        "teacher": "Ahmed Zia",
                        "teacher2": "Nasrin Sultana",
                    }[key],
                    "employee_code": {
                        "head": "EMP-001",
                        "teacher": "EMP-002",
                        "teacher2": "EMP-003",
                    }[key],
                    "designation": account["designation"],
                },
            )
            for subject_key in subject_keys:
                TeacherSubjectAssignment.all_objects.get_or_create(
                    institution=institution,
                    teacher_membership=membership,
                    subject=subjects[subject_key],
                    defaults={"is_active": True},
                )

    def _students(
        self,
        institution: Institution,
        year: AcademicYear,
        classes: dict[str, AcademicClass],
        memberships: dict[str, InstitutionMembership],
    ) -> dict[str, object]:
        head = memberships["head"]
        student_account = ACCOUNTS["student"]
        login_user = User.objects.get(phone_number=normalize_phone_number(student_account["phone"]))

        first = self._ensure_student(
            institution=institution,
            year=year,
            academic_class=classes["10"],
            student_id="ST-2026-001",
            name_bn="সাকিব হাসান",
            name_en="Sakib Hasan",
            roll="01",
            guardian_name="রফিকুল হাসান",
            guardian_phone="01811000001",
            user=login_user,
            actor_user=login_user,
        )

        extra_specs = (
            ("10", "ST-2026-002", "তানভীর আহমেদ", "Tanvir Ahmed", "02", "01811000002"),
            ("10", "ST-2026-003", "মেহেদী হাসান", "Mehedi Hasan", "03", "01811000003"),
            ("10", "ST-2026-004", "সুমাইয়া আক্তার", "Sumaiya Akter", "04", "01811000004"),
            ("10", "ST-2026-005", "নুসরাত জাহান", "Nusrat Jahan", "05", "01811000005"),
            ("10", "ST-2026-006", "আরিফুল ইসলাম", "Ariful Islam", "06", "01811000006"),
            ("10", "ST-2026-007", "ফারহানা ইয়াসমিন", "Farhana Yasmin", "07", "01811000007"),
            ("10", "ST-2026-008", "রাকিবুল হাসান", "Rakibul Hasan", "08", "01811000008"),
            ("10", "ST-2026-009", "জান্নাতুল ফেরদৌস", "Jannatul Ferdous", "09", "01811000009"),
            ("09", "ST-2026-010", "সাদিয়া ইসলাম", "Sadia Islam", "01", "01811000010"),
            ("09", "ST-2026-011", "ইমরান হোসেন", "Imran Hossain", "02", "01811000011"),
            ("09", "ST-2026-012", "তাসনিম ara", "Tasnim Ara", "03", "01811000012"),
        )
        for class_key, student_id, name_bn, name_en, roll, guardian_phone in extra_specs:
            self._ensure_student(
                institution=institution,
                year=year,
                academic_class=classes[class_key],
                student_id=student_id,
                name_bn=name_bn,
                name_en=name_en,
                roll=roll,
                guardian_name=f"{name_bn} এর অভিভাবক",
                guardian_phone=guardian_phone,
                actor_user=head.user,
            )

        enrollments = {
            str(enrollment.student_id): enrollment
            for enrollment in Enrollment.all_objects.filter(
                institution=institution, academic_year=year, status=EnrollmentStatus.ACTIVE
            )
        }
        first_profile = first
        return {"first": first, "first_profile": first_profile, "enrollments": enrollments}

    def _ensure_student(
        self,
        *,
        institution: Institution,
        year: AcademicYear,
        academic_class: AcademicClass,
        student_id: str,
        name_bn: str,
        name_en: str,
        roll: str,
        guardian_name: str,
        guardian_phone: str,
        actor_user: User,
        user: User | None = None,
    ):
        existing = StudentProfile.all_objects.filter(
            institution=institution, student_id=student_id
        ).first()
        if existing:
            return existing
        return StudentService.create_student(
            institution=institution,
            student_id=student_id,
            name_bn=name_bn,
            name_en=name_en,
            class_grade_id=str(academic_class.id),
            academic_year_id=str(year.id),
            roll_number=roll,
            guardian_name=guardian_name,
            guardian_phone=guardian_phone,
            user=user,
            actor_user=actor_user,
        )

    # ------------------------------------------------------------------
    # Operations data
    # ------------------------------------------------------------------

    def _attendance(
        self,
        institution: Institution,
        students: dict[str, object],
        memberships: dict[str, InstitutionMembership],
    ) -> None:
        periods = []
        for number in range(1, 7):
            period, _ = AttendancePeriod.all_objects.update_or_create(
                institution=institution,
                period_number=number,
                defaults={
                    "name": f"পিরিয়ড {number}",
                    "start_time": datetime.time(8 + number - 1, 0),
                    "end_time": datetime.time(8 + number - 1, 45),
                    "is_active": True,
                },
            )
            periods.append(period)

        today = timezone.localdate()
        enrollments = list(students["enrollments"].values())
        for day_offset in range(1, 13):
            attendance_date = today - datetime.timedelta(days=day_offset)
            for enrollment in enrollments:
                status = (
                    AttendanceStatus.PRESENT,
                    AttendanceStatus.PRESENT,
                    AttendanceStatus.PRESENT,
                    AttendanceStatus.ABSENT,
                )[day_offset % 4]
                AttendanceRecord.all_objects.update_or_create(
                    institution=institution,
                    enrollment=enrollment,
                    attendance_date=attendance_date,
                    period=periods[0],
                    defaults={
                        "status": status,
                        "recorded_by_membership": memberships["head"],
                    },
                )

    def _timetable(
        self,
        institution: Institution,
        year: AcademicYear,
        academic_class: AcademicClass,
        subjects: dict[str, Subject],
        memberships: dict[str, InstitutionMembership],
    ) -> None:
        periods = {
            period.period_number: period
            for period in AttendancePeriod.all_objects.filter(institution=institution)
        }
        slots = (
            (Weekday.SUNDAY, 1, "math", "teacher"),
            (Weekday.SUNDAY, 2, "english", "teacher2"),
            (Weekday.SUNDAY, 3, "science", "teacher"),
            (Weekday.SUNDAY, 4, "bangla", "teacher2"),
            (Weekday.MONDAY, 1, "english", "teacher2"),
            (Weekday.MONDAY, 2, "math", "teacher"),
            (Weekday.MONDAY, 3, "ict", "head"),
            (Weekday.MONDAY, 4, "bangla", "teacher2"),
            (Weekday.TUESDAY, 1, "math", "teacher"),
            (Weekday.TUESDAY, 2, "science", "teacher"),
            (Weekday.TUESDAY, 3, "english", "teacher2"),
            (Weekday.WEDNESDAY, 1, "bangla", "teacher2"),
            (Weekday.WEDNESDAY, 2, "math", "teacher"),
            (Weekday.WEDNESDAY, 3, "science", "teacher"),
            (Weekday.THURSDAY, 1, "english", "teacher2"),
            (Weekday.THURSDAY, 2, "ict", "head"),
            (Weekday.THURSDAY, 3, "math", "teacher"),
        )
        for weekday, period_number, subject_key, teacher_key in slots:
            TimetableAssignment.all_objects.update_or_create(
                institution=institution,
                academic_year=year,
                academic_class=academic_class,
                weekday=weekday,
                period=periods[period_number],
                defaults={
                    "subject": subjects[subject_key],
                    "teacher_membership": memberships[teacher_key],
                },
            )

    def _exams(
        self,
        institution: Institution,
        year: AcademicYear,
        classes: dict[str, AcademicClass],
        subjects: dict[str, Subject],
        students: dict[str, object],
        memberships: dict[str, InstitutionMembership],
    ) -> None:
        half_yearly, _ = ExamType.all_objects.update_or_create(
            institution=institution,
            name="অর্ধবার্ষিক পরীক্ষা",
            defaults={"requires_head_teacher_approval": True, "is_active": True},
        )
        monthly, _ = ExamType.all_objects.update_or_create(
            institution=institution,
            name="মাসিক মূল্যায়ন",
            defaults={"requires_head_teacher_approval": False, "is_active": True},
        )

        published = self._exam(
            institution,
            year,
            classes["10"],
            subjects["math"],
            half_yearly,
            "অর্ধবার্ষিক গণিত পরীক্ষা",
            datetime.date(2026, 10, 15),
            "100",
            memberships["teacher"],
            ExamStatus.PUBLISHED,
        )
        draft = self._exam(
            institution,
            year,
            classes["10"],
            subjects["english"],
            monthly,
            "মাসিক ইংরেজি মূল্যায়ন",
            datetime.date(2026, 11, 20),
            "50",
            memberships["teacher2"],
            ExamStatus.DRAFT,
        )
        teacher_draft = self._exam(
            institution,
            year,
            classes["10"],
            subjects["science"],
            monthly,
            "মাসিক বিজ্ঞান মূল্যায়ন (নম্বর এন্ট্রি)",
            datetime.date(2026, 11, 19),
            "50",
            memberships["teacher"],
            ExamStatus.DRAFT,
        )
        submitted = self._exam(
            institution,
            year,
            classes["09"],
            subjects["math"],
            half_yearly,
            "৯ম শ্রেণি গণিত মূল্যায়ন",
            datetime.date(2026, 11, 12),
            "100",
            memberships["teacher"],
            ExamStatus.SUBMITTED,
        )

        for exam, class_key, is_published in (
            (published, "10", True),
            (submitted, "09", False),
        ):
            enrollments = Enrollment.all_objects.filter(
                institution=institution,
                academic_year=year,
                class_grade=classes[class_key],
                status=EnrollmentStatus.ACTIVE,
            ).order_by("roll_number")
            for index, enrollment in enumerate(enrollments):
                if index == len(enrollments) - 1 and is_published:
                    ExamMark.all_objects.update_or_create(
                        institution=institution,
                        exam=exam,
                        enrollment=enrollment,
                        defaults={
                            "entry_status": ExamMarkEntryStatus.ABSENT,
                            "marks_obtained": None,
                            "percentage": None,
                            "entered_by_membership": memberships["teacher"],
                        },
                    )
                    continue
                marks = Decimal(str(88 - (index * 4)))
                percentage = (marks / Decimal("100") * Decimal("100")).quantize(Decimal("0.01"))
                ExamMark.all_objects.update_or_create(
                    institution=institution,
                    exam=exam,
                    enrollment=enrollment,
                    defaults={
                        "entry_status": ExamMarkEntryStatus.ENTERED,
                        "marks_obtained": marks,
                        "percentage": percentage,
                        "entered_by_membership": memberships["teacher"],
                    },
                )
        # Keep the draft exam visible with a maximum mark for teacher marks entry.
        self.stdout.write(
            "  Seeded exams: published="
            f"{published.id}, draft={draft.id}, teacher_draft={teacher_draft.id}, "
            f"submitted={submitted.id}"
        )

    def _exam(
        self,
        institution: Institution,
        year: AcademicYear,
        academic_class: AcademicClass,
        subject: Subject,
        exam_type: ExamType,
        title: str,
        exam_date: datetime.date,
        maximum_marks: str,
        creator: InstitutionMembership,
        status: str,
    ) -> Exam:
        exam, _ = Exam.all_objects.update_or_create(
            institution=institution,
            academic_year=year,
            academic_class=academic_class,
            subject=subject,
            exam_type=exam_type,
            title=title,
            defaults={
                "exam_date": exam_date,
                "maximum_marks": Decimal(maximum_marks),
                "created_by_membership": creator,
                "status": status,
                "published_at": timezone.now() if status == ExamStatus.PUBLISHED else None,
            },
        )
        return exam

    def _leaves(
        self,
        institution: Institution,
        students: dict[str, object],
        memberships: dict[str, InstitutionMembership],
    ) -> None:
        today = timezone.localdate()
        student_profile = students["first"]
        student_leave, _ = LeaveApplication.all_objects.update_or_create(
            institution=institution,
            applicant_membership=memberships["student"],
            student_profile=student_profile,
            start_date=today + datetime.timedelta(days=3),
            defaults={
                "applicant_type": LeaveApplicantType.STUDENT,
                "end_date": today + datetime.timedelta(days=4),
                "reason": "জ্বর ও ডাক্তারের পরামর্শে দুই দিন বিশ্রাম প্রয়োজন।",
                "status": LeaveStatus.PENDING,
                "submitted_at": timezone.now(),
            },
        )
        for teacher_key in ("teacher", "teacher2"):
            LeaveRecipient.all_objects.get_or_create(
                institution=institution,
                leave_application=student_leave,
                teacher_membership=memberships[teacher_key],
            )

        LeaveApplication.all_objects.update_or_create(
            institution=institution,
            applicant_membership=memberships["teacher"],
            start_date=today + datetime.timedelta(days=7),
            defaults={
                "applicant_type": LeaveApplicantType.TEACHER,
                "student_profile": None,
                "end_date": today + datetime.timedelta(days=8),
                "reason": "পারিবারিক অনুষ্ঠানে উপস্থিত থাকার জন্য ছুটি প্রয়োজন।",
                "status": LeaveStatus.PENDING,
                "submitted_at": timezone.now(),
            },
        )

        approved, _ = LeaveApplication.all_objects.update_or_create(
            institution=institution,
            applicant_membership=memberships["student"],
            start_date=today - datetime.timedelta(days=6),
            defaults={
                "applicant_type": LeaveApplicantType.STUDENT,
                "student_profile": student_profile,
                "end_date": today - datetime.timedelta(days=5),
                "reason": "পূর্বে অনুমোদিত চিকিৎসা ছুটি।",
                "status": LeaveStatus.APPROVED,
                "submitted_at": timezone.now() - datetime.timedelta(days=8),
                "decided_at": timezone.now() - datetime.timedelta(days=7),
            },
        )
        LeaveDecision.all_objects.get_or_create(
            institution=institution,
            leave_application=approved,
            decision=LeaveDecisionType.APPROVED,
            defaults={
                "decided_by_membership": memberships["head"],
                "comment": "চিকিৎসার কারণে অনুমোদিত।",
            },
        )

    def _notes(
        self,
        institution: Institution,
        classes: dict[str, AcademicClass],
        subjects: dict[str, Subject],
        memberships: dict[str, InstitutionMembership],
    ) -> None:
        notes = (
            (
                "গণিত: দ্বিঘাত সমীকরণের সূত্রাবলি",
                "math",
                "teacher",
                "দ্বিঘাত সমীকরণ সমাধানের সূত্র, উদাহরণ ও অনুশীলনী ৩.২ এর সমাধান।",
            ),
            (
                "ইংরেজি: Paragraph Writing Guide",
                "english",
                "teacher2",
                "A structured guide to writing a five-sentence paragraph with linking words.",
            ),
            (
                "বিজ্ঞান: কোষ বিভাজন",
                "science",
                "teacher",
                "মাইটোসিস ও মিয়োসিসের ধাপ, পার্থক্য এবং পরীক্ষায় আসার মতো প্রশ্ন।",
            ),
        )
        for title, subject_key, teacher_key, content in notes:
            Note.all_objects.update_or_create(
                institution=institution,
                academic_class=classes["10"],
                subject=subjects[subject_key],
                title=title,
                defaults={
                    "created_by_membership": memberships[teacher_key],
                    "description": "১০ম শ্রেণির জন্য প্রকাশিত ক্লাস নোট।",
                    "content_type": NoteContentType.TEXT,
                    "text_content": content,
                    "visibility_status": NoteVisibility.PUBLISHED,
                },
            )

    def _feedback(
        self,
        institution: Institution,
        year: AcademicYear,
        classes: dict[str, AcademicClass],
        subjects: dict[str, Subject],
        students: dict[str, object],
        memberships: dict[str, InstitutionMembership],
    ) -> None:
        student_profile = students["first"]
        TeacherFeedback.all_objects.update_or_create(
            institution=institution,
            student_profile=student_profile,
            teacher_membership=memberships["teacher"],
            subject=subjects["math"],
            academic_year=year,
            defaults={
                "clarity": 5,
                "helpfulness": 5,
                "pace": 4,
                "conduct": 5,
                "effectiveness": 4,
                "comment": "স্যার খুব সুন্দরভাবে গণিত বুঝিয়ে দেন।",
                "moderation_status": FeedbackModerationStatus.PENDING,
            },
        )

        approved, _ = TeacherFeedback.all_objects.update_or_create(
            institution=institution,
            student_profile=student_profile,
            teacher_membership=memberships["teacher2"],
            subject=subjects["english"],
            academic_year=year,
            defaults={
                "clarity": 4,
                "helpfulness": 5,
                "pace": 4,
                "conduct": 5,
                "effectiveness": 4,
                "comment": "ইংরেজি ক্লাসে নিয়মিত অনুশীলন করানো হয়।",
                "moderation_status": FeedbackModerationStatus.APPROVED,
                "moderated_by_membership": memberships["head"],
                "moderated_at": timezone.now() - datetime.timedelta(days=2),
            },
        )

        observation, _ = ClassQualityObservation.all_objects.update_or_create(
            institution=institution,
            academic_year=year,
            academic_class=classes["10"],
            teacher_membership=memberships["teacher"],
            observation_date=timezone.localdate() - datetime.timedelta(days=5),
            defaults={
                "reviewer_membership": memberships["head"],
                "regularity_notes": "ক্লাস নিয়মিত নেওয়া হয়।",
                "punctuality_notes": "সময়ানুবর্তিতা ভালো।",
                "syllabus_progress_notes": "সিলেবাস অনুযায়ী এগোচ্ছেন।",
                "observations": "শিক্ষার্থীদের প্রশ্ন করার সুযোগ বেশি দেওয়া দরকার।",
                "improvement_plan": "প্রতি ক্লাসে অন্তত পাঁচটি প্রশ্ন-উত্তর সেশন রাখুন।",
            },
        )
        self.stdout.write(f"  Seeded feedback: pending={approved.id}, observation={observation.id}")

    def _next_year(self, institution: Institution, next_year: AcademicYear) -> None:
        # Referenced so the planned year is available in the promotion dropdown.
        _ = next_year
