# OCE-55 — SMS/Email Template Review Packet

**Status:** DRAFT COPY — **not approved for production**. Owner must review and approve Bangla and English copy before release.

**Source draft:** `backend/apps/communications/templates.py` (`COPY_STATUS = DRAFT_PENDING_OWNER_APPROVAL`).

## 1. Approval checklist

- [ ] Approve Bangla result SMS copy
- [ ] Approve English result SMS copy
- [ ] Approve Bangla monthly attendance SMS copy
- [ ] Approve English monthly attendance SMS copy
- [ ] Approve Bangla absence SMS copy
- [ ] Approve English absence SMS copy
- [ ] Approve email subjects
- [ ] Confirm `can_receive_sms` remains the only SMS opt-out control for Release One
- [ ] Confirm guardian email delivery policy (no consent field exists beyond active guardian + email)

## 2. Templates and placeholders

All placeholders are allowlisted in code; unknown/missing values fail rendering.

### Result publication (`result`)

| Field | Placeholder |
| :--- | :--- |
| Student name | `{student_name}` |
| Exam name | `{exam_name}` |
| Percentage | `{percentage}` |
| Institution name | `{institution_name}` |

Bangla draft:
> প্রিয় অভিভাবক, {student_name}-এর {exam_name} পরীক্ষার ফলাফল প্রকাশিত হয়েছে। প্রাপ্ত নম্বর {percentage}%। - {institution_name}

English draft:
> Dear Guardian, {student_name}'s {exam_name} result has been published. Score {percentage}%. - {institution_name}

### Monthly attendance (`monthly_attendance`)

Uses the D77 fields exactly.

| Field | Placeholder |
| :--- | :--- |
| Student name / ID | `{student_name}` / `{student_id}` |
| Class | `{class_name}` |
| Month | `{month}` |
| Periods / present / absent / approved leave | `{recorded_periods}` / `{present}` / `{absent}` / `{approved_leave}` |
| Attendance percentage | `{attendance_percentage}` |
| Institution | `{institution_name}` |

Bangla draft:
> প্রিয় অভিভাবক, {month}-এ {student_name} ({student_id}, {class_name})-এর উপস্থিতি: মোট {recorded_periods}, উপস্থিত {present}, অনুপস্থিত {absent}, অনুমোদিত ছুটি {approved_leave}। উপস্থিতির হার {attendance_percentage}%। - {institution_name}

English draft:
> Dear Guardian, attendance for {student_name} ({student_id}, {class_name}) in {month}: periods {recorded_periods}, present {present}, absent {absent}, approved leave {approved_leave}. Attendance {attendance_percentage}%. - {institution_name}

### Immediate absence (`absence`)

| Field | Placeholder |
| :--- | :--- |
| Student name | `{student_name}` |
| Date | `{attendance_date}` |
| Class | `{class_name}` |
| Institution | `{institution_name}` |

Bangla draft:
> প্রিয় অভিভাবক, {student_name} আজ ({attendance_date}) {class_name}-এ অনুপস্থিত ছিল। - {institution_name}

English draft:
> Dear Guardian, {student_name} was absent from {class_name} today ({attendance_date}). - {institution_name}

### Email subjects

| Event | Bangla | English |
| :--- | :--- | :--- |
| Absence | অনুপস্থিতি বিজ্ঞপ্তি | Absence notice |
| Monthly | মাসিক উপস্থিতি প্রতিবেদন | Monthly attendance report |
| Result | পরীক্ষার ফলাফল প্রকাশ | Exam result published |

## 3. Delivery behavior

- Bangla is the default rendered language; English templates are prepared for future locale selection.
- SMS length is validated with the existing GSM-7/UCS-2 encoder; Bangla uses UCS-2.
- Email uses the same body and the approved subject above via M4.
- Missing guardian phone/email and disabled SMS eligibility are skipped and counted.
- No inbound STOP or self-service opt-out exists in Release One.
- The unresolved `student_phone` recipient/deduplication rule is **not implemented**; existing guardian recipient resolution is used.

## 4. Blocking decision

The `student_phone` phrase remains ambiguous. Implementation currently uses existing guardian phone/email resolution and **does not** deduplicate by student phone. Owner must clarify before any change to recipient resolution.
