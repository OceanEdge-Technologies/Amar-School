"""Backfill class-subject links from existing timetable rows (D78 / OCE-148).

Every existing timetable assignment already encodes a class, subject and
teacher, so the curriculum links are derived from live data. Nothing is
deleted or rewritten; the reverse operation is intentionally a no-op to keep
the derived links even if the migration is rolled back.
"""

from __future__ import annotations

from django.db import migrations


def backfill_class_subjects(apps, schema_editor):
    TimetableAssignment = apps.get_model("timetables", "TimetableAssignment")
    ClassSubject = apps.get_model("academic", "ClassSubject")
    ClassSubjectTeacher = apps.get_model("academic", "ClassSubjectTeacher")

    rows = TimetableAssignment._base_manager.all().values_list(
        "institution_id", "academic_class_id", "subject_id", "teacher_membership_id"
    )
    links: dict[tuple[int, int, int], object] = {}
    for institution_id, class_id, subject_id, teacher_id in rows.iterator():
        key = (institution_id, class_id, subject_id)
        link = links.get(key)
        if link is None:
            link, _ = ClassSubject._base_manager.get_or_create(
                institution_id=institution_id,
                academic_class_id=class_id,
                subject_id=subject_id,
                defaults={"is_active": True},
            )
            links[key] = link
        ClassSubjectTeacher._base_manager.get_or_create(
            institution_id=institution_id,
            class_subject_id=link.pk,
            teacher_membership_id=teacher_id,
            defaults={"is_active": True},
        )


class Migration(migrations.Migration):
    dependencies = [
        ("academic", "0003_classsubject_classsubjectteacher_and_more"),
        ("timetables", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(backfill_class_subjects, migrations.RunPython.noop),
    ]
