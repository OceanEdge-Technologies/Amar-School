"""Draft bilingual communication templates (OCE-55).

COPY STATUS: DRAFT — pending product-owner review. These strings are not approved
production copy. Templates use allowlisted placeholders only.
"""

from __future__ import annotations

from string import Formatter

COPY_STATUS = "DRAFT_PENDING_OWNER_APPROVAL"

TEMPLATES: dict[str, dict[str, str]] = {
    "absence": {
        "bn": (
            "প্রিয় অভিভাবক, {student_name} আজ ({attendance_date}) {class_name}-এ "
            "অনুপস্থিত ছিল। - {institution_name}"
        ),
        "en": (
            "Dear Guardian, {student_name} was absent from {class_name} today "
            "({attendance_date}). - {institution_name}"
        ),
    },
    "monthly_attendance": {
        "bn": (
            "প্রিয় অভিভাবক, {month}-এ {student_name} ({student_id}, {class_name})-এর "
            "উপস্থিতি: মোট {recorded_periods}, উপস্থিত {present}, অনুপস্থিত {absent}, "
            "অনুমোদিত ছুটি {approved_leave}। উপস্থিতির হার {attendance_percentage}%। "
            "- {institution_name}"
        ),
        "en": (
            "Dear Guardian, attendance for {student_name} ({student_id}, {class_name}) "
            "in {month}: periods {recorded_periods}, present {present}, absent {absent}, "
            "approved leave {approved_leave}. Attendance {attendance_percentage}%. "
            "- {institution_name}"
        ),
    },
    "result": {
        "bn": (
            "প্রিয় অভিভাবক, {student_name}-এর {exam_name} পরীক্ষার ফলাফল প্রকাশিত হয়েছে। "
            "প্রাপ্ত নম্বর {percentage}%। - {institution_name}"
        ),
        "en": (
            "Dear Guardian, {student_name}'s {exam_name} result has been published. "
            "Score {percentage}%. - {institution_name}"
        ),
    },
}

EMAIL_SUBJECTS: dict[str, dict[str, str]] = {
    "absence": {"bn": "অনুপস্থিতি বিজ্ঞপ্তি", "en": "Absence notice"},
    "monthly_attendance": {"bn": "মাসিক উপস্থিতি প্রতিবেদন", "en": "Monthly attendance report"},
    "result": {"bn": "পরীক্ষার ফলাফল প্রকাশ", "en": "Exam result published"},
}

ALLOWED_PLACEHOLDERS: dict[str, set[str]] = {
    "absence": {"student_name", "attendance_date", "class_name", "institution_name"},
    "monthly_attendance": {
        "student_name",
        "student_id",
        "class_name",
        "month",
        "recorded_periods",
        "present",
        "absent",
        "approved_leave",
        "attendance_percentage",
        "institution_name",
    },
    "result": {"student_name", "exam_name", "percentage", "institution_name"},
}


class TemplateError(ValueError):
    """Raised when a template is unknown or a placeholder is not allowlisted."""


def template_placeholders(key: str, locale: str = "bn") -> set[str]:
    if key not in TEMPLATES or locale not in TEMPLATES[key]:
        raise TemplateError(f"Unknown template {key}/{locale}.")
    return {name for _, name, _, _ in Formatter().parse(TEMPLATES[key][locale]) if name}


def render(key: str, locale: str, context: dict) -> str:
    """Render a draft template with strict allowlisted placeholders."""
    if key not in TEMPLATES or locale not in TEMPLATES[key]:
        raise TemplateError(f"Unknown template {key}/{locale}.")

    allowed = ALLOWED_PLACEHOLDERS[key]
    used = template_placeholders(key, locale)
    if not used <= allowed:
        raise TemplateError(f"Template {key}/{locale} uses non-allowlisted placeholders.")

    missing = used - set(context)
    if missing:
        raise TemplateError(f"Missing template values: {', '.join(sorted(missing))}.")

    try:
        return TEMPLATES[key][locale].format(**{name: context[name] for name in used})
    except (KeyError, ValueError) as exc:
        raise TemplateError(f"Template {key}/{locale} could not be rendered.") from exc


def email_subject(key: str, locale: str = "bn") -> str:
    return EMAIL_SUBJECTS[key][locale]
