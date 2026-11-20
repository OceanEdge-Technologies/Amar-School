"""Student CSV import validation and commit (OCE-51 / M5.15)."""

from __future__ import annotations

import csv
import io

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.translation import gettext_lazy as _

from apps.academic.models import AcademicClass, AcademicYear
from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.models import User
from apps.users.validators import normalize_phone_number

from .models import StudentProfile
from .services import StudentService

REQUIRED_COLUMNS = ("student_id", "name_bn", "name_en", "class_code")
OPTIONAL_COLUMNS = (
    "admission_number",
    "phone_number",
    "contact_phone",
    "roll_number",
    "guardian_name",
    "guardian_phone",
    "guardian_relationship",
    "address",
)
MAX_BYTES = 2 * 1024 * 1024
MAX_ROWS = 2000


def _read_rows(uploaded_file) -> tuple[list[str], list[dict]]:
    if uploaded_file.size > MAX_BYTES:
        raise ValidationError({"file": _("CSV file must be 2 MB or smaller.")})
    try:
        text = uploaded_file.read().decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValidationError({"file": _("CSV must be UTF-8 encoded.")}) from exc
    reader = csv.DictReader(io.StringIO(text))
    headers = [header.strip().lower() for header in (reader.fieldnames or [])]
    missing = [column for column in REQUIRED_COLUMNS if column not in headers]
    if missing:
        raise ValidationError(
            {"file": _("Missing required columns: %(columns)s") % {"columns": ", ".join(missing)}}
        )
    rows = []
    for raw in reader:
        row = {}
        for key, value in raw.items():
            if key is None:
                continue
            if isinstance(value, list):
                value = ",".join(str(item) for item in value if item is not None)
            row[key.strip().lower()] = (value or "").strip()
        if not any(row.values()):
            continue
        rows.append(row)
    if len(rows) > MAX_ROWS:
        raise ValidationError({"file": _("A single import can contain at most 2000 rows.")})
    return headers, rows


def _resolve_class(institution: Institution, value: str):
    if not value:
        return None
    return (
        AcademicClass.all_objects.filter(institution=institution).filter(code__iexact=value).first()
        or AcademicClass.all_objects.filter(institution=institution, name__iexact=value).first()
    )


def _validate_rows(institution: Institution, rows: list[dict]) -> tuple[list[dict], list[dict]]:
    active_year = AcademicYear.all_objects.filter(institution=institution, is_active=True).first()
    if active_year is None:
        raise ValidationError({"file": _("An active academic year is required for import.")})

    preview: list[dict] = []
    errors: list[dict] = []
    seen_student_ids: set[str] = set()
    seen_admissions: set[str] = set()

    for index, row in enumerate(rows, start=2):
        row_errors: list[str] = []
        student_id = row.get("student_id", "")
        name_bn = row.get("name_bn", "")
        name_en = row.get("name_en", "")
        class_value = row.get("class_code", "")

        if not student_id:
            row_errors.append("student_id is required")
        elif student_id in seen_student_ids:
            row_errors.append("duplicate student_id within file")
        seen_student_ids.add(student_id)
        if not name_bn and not name_en:
            row_errors.append("name_bn or name_en is required")
        if not class_value:
            row_errors.append("class_code is required")

        contact_phone = row.get("contact_phone", "").strip()
        if contact_phone:
            try:
                contact_phone = normalize_phone_number(contact_phone)
            except Exception:
                row_errors.append("contact_phone is not a valid Bangladeshi mobile number")

        admission = row.get("admission_number", "")
        if admission:
            if admission in seen_admissions:
                row_errors.append("duplicate admission_number within file")
            seen_admissions.add(admission)
            if StudentProfile.all_objects.filter(
                institution=institution, admission_number=admission
            ).exists():
                row_errors.append("admission_number already exists")

        if (
            student_id
            and StudentProfile.all_objects.filter(
                institution=institution, student_id=student_id
            ).exists()
        ):
            row_errors.append("student_id already exists")

        academic_class = _resolve_class(institution, class_value)
        if academic_class is None:
            row_errors.append("class_code does not match an institution class")
        elif not academic_class.is_active:
            row_errors.append("class is archived")

        if row_errors:
            errors.append({"row": index, "student_id": student_id, "errors": row_errors})
            continue

        preview.append(
            {
                "row": index,
                "student_id": student_id,
                "name_bn": name_bn,
                "name_en": name_en,
                "class_id": str(academic_class.id),
                "class_name": academic_class.name,
                "admission_number": admission,
                "phone_number": row.get("phone_number", ""),
                "contact_phone": contact_phone,
                "roll_number": row.get("roll_number", ""),
                "guardian_name": row.get("guardian_name", ""),
                "guardian_phone": row.get("guardian_phone", ""),
                "guardian_relationship": row.get("guardian_relationship", "") or "LEGAL_GUARDIAN",
                "address": row.get("address", ""),
            }
        )

    return preview, errors


class StudentImportService:
    @classmethod
    def preview(cls, institution: Institution, uploaded_file):
        _headers, rows = _read_rows(uploaded_file)
        preview, errors = _validate_rows(institution, rows)
        return {
            "total": len(rows),
            "valid": len(preview),
            "invalid": len(errors),
            "errors": errors,
            "preview": preview[:50],
        }

    @classmethod
    @transaction.atomic
    def commit(
        cls,
        *,
        institution: Institution,
        uploaded_file,
        actor_user: User,
        actor_membership,
        request_id: str = "",
        ip_address: str | None = None,
    ):
        _headers, rows = _read_rows(uploaded_file)
        preview, errors = _validate_rows(institution, rows)
        if errors:
            return {"created": 0, "errors": errors}
        active_year = AcademicYear.all_objects.get(institution=institution, is_active=True)

        created = 0
        for row in preview:
            StudentService.create_student(
                institution=institution,
                student_id=row["student_id"],
                name_bn=row["name_bn"],
                name_en=row["name_en"],
                admission_number=row["admission_number"],
                phone_number=row["phone_number"],
                contact_phone=row["contact_phone"],
                class_grade_id=row["class_id"],
                academic_year_id=str(active_year.id),
                roll_number=row["roll_number"],
                guardian_name=row["guardian_name"],
                guardian_phone=row["guardian_phone"],
                guardian_relationship=row["guardian_relationship"],
                address=row["address"],
                actor_user=actor_user,
                actor_membership=actor_membership,
                request_id=request_id,
                ip_address=ip_address,
            )
            created += 1
        record_audit_event(
            action_code="student.imported",
            entity_type="student_import",
            entity_id=str(institution.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={"created": created, "total_rows": len(rows)},
        )
        return {"created": created, "errors": []}
