# Self-Serve Onboarding (No Platform Admin Bootstrap)

## Why

Previously every institution needed a platform superuser to create the tenant and the
first Head Teacher. That made the product impossible to start without operator access.
The registration flow now bootstraps the tenant and its leadership in one step.

## Flows

### 1. Create an institution (Head Teacher / Coaching Director)

1. Open `/register`.
2. Choose **Create institution**.
3. Enter the institution name, choose **School** or **Coaching center**, then name, phone and PIN.
4. Verify the OTP.
5. The account is created and signed in as:
   - `HEAD_TEACHER` for a school
   - `COACHING_DIRECTOR` for a coaching center
6. The institution is `ACTIVE` immediately and appears in the public directory.

No approval is required because the creator is the institution's first leadership member.
The creator can never be a pending member of their own new tenant.

### 2. Join an existing institution (Teacher / Staff / Student)

1. Open `/register`.
2. Choose **Join an institution**.
3. Pick the institution from the public directory and choose Teacher, Staff or Student.
4. Verify the OTP.
5. A `PENDING` membership is created. The user can sign in to a **limited waiting
   screen** (`/registration-pending`) but cannot read or change any institution data.
6. The institution's Head Teacher / Director opens **Dashboard → Pending Registration
   Approvals** and approves or rejects.

### 3. Approval

- Teacher approval creates the `TeacherProfile` automatically, so the teacher appears in
  the Teachers directory immediately and can be assigned subjects/classes.
- Student approval asks the approver for student ID, academic year, class/batch and
  optional guardian details, then creates the `StudentProfile` + enrollment atomically.
- Approval activates the membership. The user must sign in again (or refresh the waiting
  screen) to receive full access.
- Rejection leaves the account without an active membership; it can only see the
  "membership not active" screen.

## API contract

`POST /api/v1/auth/register/` (public, OTP token required)

```json
{
  "phone_number": "017XXXXXXXX",
  "pin": "246810",
  "name": "Full Name",
  "verification_token": "...",
  "mode": "create",
  "institution_name": "Sunrise Model School",
  "institution_type": "SCHOOL",
  "role": "HEAD_TEACHER"
}
```

- `mode=create`: `institution_name` required; role is derived (`HEAD_TEACHER` for
  `SCHOOL`, `COACHING_DIRECTOR` for `COACHING_CENTER`).
- `mode=join`: `institution_id` required; only `TEACHER`, `AUTHORIZED_STAFF` and
  `STUDENT` are accepted. Leadership roles cannot be requested.
- Legacy payloads without `mode` still work when `institution_id` is present, but the
  same join-role restriction applies.

`POST /api/v1/auth/login/` returns:

```json
{
  "user": { "status": "ACTIVE", "...": "..." },
  "memberships": [],
  "pending_memberships": [
    { "institution": 7, "institution_name": "Sunrise Model School", "role": "TEACHER", "status": "PENDING" }
  ]
}
```

The global user account is `ACTIVE` after OTP verification. Tenant access is controlled
by membership status, not by the account status. This lets a pending user see only the
waiting screen while every tenant endpoint still returns 403/404.

Approval payload:

```json
{
  "student": {
    "student_id": "ST-001",
    "academic_year_id": "<uuid>",
    "class_grade_id": "<uuid>",
    "roll_number": "01",
    "guardian_name": "Guardian",
    "guardian_phone": "017XXXXXXXX"
  }
}
```

`student` is optional for legacy API callers and required by the UI for student
approvals.

## Security invariants

- Only OTP-verified phone numbers can create institutions.
- A join request cannot ask for `HEAD_TEACHER` or `COACHING_DIRECTOR`.
- Pending memberships never satisfy `get_active_membership`, so all tenant data stays
  protected.
- Institution codes are globally unique; duplicates get a numeric suffix.
- Approval remains limited to `HEAD_TEACHER`, `COACHING_DIRECTOR` or
  `AUTHORIZED_STAFF` in the same tenant.
