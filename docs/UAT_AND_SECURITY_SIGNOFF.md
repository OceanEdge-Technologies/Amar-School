# UAT, Security Sign-Off and Go-Live Checklist (OCE-93)

**Status:** preparation only. No UAT, staging security test or launch approval has been performed.

## 1. UAT prerequisites

- Staging deployment matching production settings; no debug; separate credentials.
- Representative tenants: School (Basic/Standard/Premium) and Coaching Center.
- Users for Head Teacher, Coaching Director, Assistant Head Teacher (`HEAD_TEACHER` + designation), Authorized Staff, Teacher, Student.
- Seeded students, guardians, academic years/classes/periods, attendance, exams/results, notes/documents.
- SMS/email providers in mock/console mode unless the owner approves a controlled one-message test.
- Monitoring and backup/restore targets available.

## 2. Role journeys

### Head Teacher / Coaching Director
- Login, OTP, PIN reset, institution context and permissions.
- Academic year activation, classes/batches, holidays, enrollments/promotions/withdrawals.
- Student and teacher create/update/deactivate; subject assignment; imports.
- Attendance correction, leave decisions, exam approval/publication, notes/documents.
- Reports, subscriptions/entitlements, audit log access, settings.

### Assistant Head Teacher
- Confirm `HEAD_TEACHER` membership + designation display; no separate auth role.
- Authorized actions match Head Teacher role; no elevated pages outside D04.

### Authorized Staff
- Student/teacher management where permitted; restricted document view/upload; no leadership creation or document deletion.
- SMS dispatch only if allowed; no plan/entitlement editing.

### Teacher
- Read faculty/student directory per scope; attendance/marks/exams; no teacher/student mutation.
- Notes upload; feedback; timetable view; no guardian notifications to self.

### Student
- Own profile/attendance/results; contact phone update; no cross-student or directory access.
- No guardian/PII leakage.

## 3. Security and privacy checks

- Anonymous requests to protected endpoints return 401/403, never data.
- Cross-tenant IDs return 404/403; tenant headers cannot be forged.
- Role matrix negative tests: Teacher/Student mutations, membership management, import, audit, settings.
- PII redaction in logs/errors/audit; no passwords/PIN/OTP/phone in provider logs.
- Rate limits and lockout behavior; file upload validation; private storage URLs expire.
- AI entitlement denial returns `ENTITLEMENT_REQUIRED`; no student PII in prompts/logs.
- Guardian notifications only to eligible guardians; student contact phone never used.
- Backup/restore uses non-production target; secrets remain outside Git/images.

## 4. Operational checks

- Health probes and alert routes visible; queue/dead-letter/outbox monitored.
- Backup timer/runbook tested; restore drill evidence attached (OCE-88).
- Rollback procedure reviewed; previous image and backup available.
- Migration rehearsal and post-deploy smoke checks recorded.

## 5. Go/No-Go sign-off

| Area | Owner/Reviewer | Evidence | Result |
| :--- | :--- | :--- | :--- |
| Functional UAT | Product owner | Journey checklist | Pending |
| Tenant isolation/permissions | Security reviewer | Test report | Pending |
| Privacy/legal/consent | Owner/legal | Written approval | Pending |
| Backup/restore | Ops | Drill timings/checksums | Pending |
| Monitoring/incident | Ops | Alert test/runbook | Pending |
| Release/rollback | Engineering | Rehearsal evidence | Pending |
| Go/No-Go | Samiul | Signed decision | Pending |

No launch may proceed while any required row is Pending or Failed.

## 6. Post-launch watch

- First 24–72 hours: error rate, latency, queues, provider failures, backups, support tickets.
- Rollback authority and communication channel recorded.
- Defects triaged with severity/owner; no silent production data edits.

## 7. Evidence recorded on the deployed staging host (2026-11-22)

| Area | Evidence | Result |
| :--- | :--- | :--- |
| Tenant isolation / auth | anonymous `/students/` 401; teacher and staff `/reports/...` 403 | Partial — role denial verified, cross-tenant not possible with one seeded tenant |
| Backup/restore | `deploy/restore_drill.sh`: 4 s, 1 institution / 53 users / 50 students, scratch DB dropped | Passed |
| Monitoring | `/health/*` all 200; 5-minute timer logging failures to journal | Partial — no paging channel |
| Release/rollback | commit-tagged images, pre-deploy backup, health verification | Partial — rollback not rehearsed |
| Functional UAT | not executed | Pending |
| Privacy/legal/consent | not executed | Pending |
| Go/No-Go | not signed | Pending |

Any row marked Partial or Pending blocks go-live.
