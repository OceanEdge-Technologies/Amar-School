"""Draft template rendering and SMS length tests (OCE-55)."""

import pytest

from apps.common.notifications.encoding import calculate_sms_parts
from apps.communications.templates import COPY_STATUS, TemplateError, render


def _context():
    return {
        "student_name": "তানভীর",
        "attendance_date": "2026-01-05",
        "class_name": "দশম শ্রেণি",
        "institution_name": "আমার স্কুল",
        "student_id": "ST-1",
        "month": "2026-01",
        "recorded_periods": 20,
        "present": 18,
        "absent": 1,
        "approved_leave": 1,
        "attendance_percentage": 90.0,
        "exam_name": "বার্ষিক পরীক্ষা",
        "percentage": 82.5,
    }


def test_draft_copy_is_explicitly_marked_pending():
    assert COPY_STATUS == "DRAFT_PENDING_OWNER_APPROVAL"


@pytest.mark.parametrize("key", ["absence", "monthly_attendance", "result"])
@pytest.mark.parametrize("locale", ["bn", "en"])
def test_templates_render_in_both_languages(key, locale):
    text = render(key, locale, _context())
    assert text
    assert "{" not in text and "}" not in text
    parts, encoding, _ = calculate_sms_parts(text)
    assert parts >= 1
    assert encoding in {"GSM-7", "UCS-2"}


def test_missing_value_is_rejected():
    context = _context()
    context.pop("exam_name")
    with pytest.raises(TemplateError):
        render("result", "bn", context)
