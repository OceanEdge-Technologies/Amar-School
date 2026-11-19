"""Teacher CSV import validation and commit (OCE-52 / M5.16)."""

from __future__ import annotations

import csv
import io

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.translation import gettext_lazy as _

from apps.common.audit.services import record_audit_event
from apps.institutions.models import Institution
from apps.users.models import InstitutionMembership, MembershipStatus, User, UserRole
from apps.users.permissions import ALLOWED_INSTITUTION_ROLES
from apps.users.validators import normalize_phone_number

from .models import TeacherProfile
from .services import TEACHER_LEADERSHIP_ROLES, TEACHING_ROLES, TeacherService

REQUIRED_COLUMNS = ("name_bn", "name_en", "phone_number")
OPTIONAL_COLUMNS = ("role", "employee_code", "designation")
MAX_BYTES = 2 * 1024 * 1024
MAX_ROWS = 2000


def _read_rows(uploaded_file) -> list[dict]:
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
    return rows


def _validate_rows(
    institution: Institution,
    rows: list[dict],
    actor_membership: InstitutionMembership | None = None,
):
    preview: list[dict] = []
    errors: list[dict] = []
    seen_phones: set[str] = set()
    seen_codes: set[str] = set()
    allowed_roles = set(TEACHING_ROLES)
    permitted_roles = allowed_roles & set(
        ALLOWED_INSTITUTION_ROLES.get(institution.institution_type, set())
    )
    actor_can_add_leadership = (
        actor_membership is None or actor_membership.role in TEACHER_LEADERSHIP_ROLES
    )

    for index, row in enumerate(rows, start=2):
        row_errors: list[str] = []
        name_bn = row.get("name_bn", "")
        name_en = row.get("name_en", "")
        phone_raw = row.get("phone_number", "")
        role = (row.get("role", "") or UserRole.TEACHER).upper()
        employee_code = row.get("employee_code", "")
        designation = row.get("designation", "")

        if not name_bn or not name_en:
            row_errors.append("name_bn and name_en are required")
        phone = ""
        if not phone_raw:
            row_errors.append("phone_number is required")
        else:
            try:
                phone = normalize_phone_number(phone_raw)
            except ValidationError:
                row_errors.append("phone_number is invalid")
        if phone:
            if phone in seen_phones:
                row_errors.append("duplicate phone_number within file")
            seen_phones.add(phone)
            existing_membership = InstitutionMembership.all_objects.filter(
                institution=institution,
                user__phone_number=phone,
                role__in=allowed_roles,
                status=MembershipStatus.ACTIVE,
            ).exists()
            if existing_membership:
                row_errors.append("phone already belongs to an active teacher")

        if role not in allowed_roles:
            row_errors.append("role must be TEACHER or HEAD_TEACHER")
        elif role not in permitted_roles:
            row_errors.append(f"{role} is not permitted for this institution type")
        elif role == UserRole.HEAD_TEACHER and not actor_can_add_leadership:
            row_errors.append("only institution leadership can create a HEAD_TEACHER")

        if employee_code:
            if employee_code in seen_codes:
                row_errors.append("duplicate employee_code within file")
            seen_codes.add(employee_code)
            if TeacherProfile.all_objects.filter(
                institution=institution, employee_code=employee_code
            ).exists():
                row_errors.append("employee_code already exists")

        if row_errors:
            errors.append({"row": index, "phone_number": phone_raw, "errors": row_errors})
            continue

        preview.append(
            {
                "row": index,
                "name_bn": name_bn,
                "name_en": name_en,
                "phone_number": phone,
                "role": role,
                "employee_code": employee_code,
                "designation": designation,
            }
        )
    return preview, errors


class TeacherImportService:
    @classmethod
    def preview(
        cls,
        institution: Institution,
        uploaded_file,
        actor_membership: InstitutionMembership | None = None,
    ):
        rows = _read_rows(uploaded_file)
        preview, errors = _validate_rows(institution, rows, actor_membership=actor_membership)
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
        actor_membership: InstitutionMembership,
        request_id: str = "",
        ip_address: str | None = None,
    ):
        rows = _read_rows(uploaded_file)
        preview, errors = _validate_rows(institution, rows, actor_membership=actor_membership)
        if errors:
            return {"created": 0, "errors": errors}

        created = 0
        for row in preview:
            TeacherService.create_teacher(
                institution=institution,
                name_bn=row["name_bn"],
                name_en=row["name_en"],
                phone_number=row["phone_number"],
                role=row["role"],
                employee_code=row["employee_code"],
                designation=row["designation"],
                actor_user=actor_user,
                actor_membership=actor_membership,
                request_id=request_id,
                ip_address=ip_address,
            )
            created += 1
        record_audit_event(
            action_code="teacher.imported",
            entity_type="teacher_import",
            entity_id=str(institution.id),
            institution=institution,
            actor_user=actor_user,
            actor_membership=actor_membership,
            request_id=request_id,
            ip_address=ip_address,
            after_data={"created": created, "total_rows": len(rows)},
        )
        return {"created": created, "errors": []}
