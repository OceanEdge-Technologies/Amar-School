# M9 Launch Runbooks and Go-Live Package (OCE-89–OCE-93)

**Status:** provider-neutral preparation. No hosting chosen, no accounts, no production configuration, no deployment.

## 1. Hosting / production requirements (OCE-89 / OCE-90)

Decision still required: provider, region, budget, managed vs self-hosted PostgreSQL/Redis, object storage and backup retention. See `docs/M8_M9_LAUNCH_READINESS.md` for the comparison and indicative cost bands.

Required regardless of provider:

- PostgreSQL 16 with tested backups and a non-production restore target.
- Separate Redis broker (`noeviction`) and cache instance/role.
- Celery worker(s) and beat; private object storage with encryption.
- TLS, DNS, secrets manager, least-privilege service accounts.
- No secrets in source, CI logs, images or client bundles.

## 2. CI/CD and release (OCE-91)

Required release sequence:

1. CI on the exact commit: lint, backend tests, migration drift, frontend checks, container build.
2. Immutable image/artifact tagged with the commit SHA.
3. Pre-deploy: database backup, `makemigrations --check`, `manage.py check`, dependency health.
4. Apply migrations in a controlled job; stop on failure.
5. Deploy, run health/readiness checks and smoke tests.
6. Roll back the application image on failed checks; database rollback is restore-based, never destructive reverse migrations.

Not implemented here: registry push, deployment target, deploy credentials, environment promotion. These require owner/provider approval.

## 3. Monitoring, alerts and incident response (OCE-92)

Minimum signals:

- API latency/error rate; DB connections/latency; Redis cache and broker; Celery queue depth/retries/dead-letter.
- Storage health, SMS/email delivery failures, outbox backlog, rate-limit degradation.
- Backup success/failure and restore readiness.

Runbook expectations:

- On-call owner/contact and escalation path.
- Provider outage: disable async dispatch safely, preserve outbox, retry after recovery.
- Redis broker loss: web remains up; tasks pause; no duplicate sends on replay.
- Database degradation: fail closed, protect tenant isolation, no ad-hoc production restores.
- Incident record with timeline, impact, audit evidence and follow-up owner.

No alert provider or paging vendor is selected.

## 4. UAT and security sign-off (OCE-93)

Role journeys to execute on staging: Head Teacher, Coaching Director, Assistant Head Teacher (HEAD_TEACHER + designation), Authorized Staff, Teacher, Student.

Check:

- Login/OTP/PIN reset, tenant switching, permissions and 403/404 behaviour.
- Student/teacher CRUD, attendance/leave/results, notes/documents, reports, imports.
- Guardian SMS/email only to eligible guardians; approval-leave suppression; result once after publication.
- Entitlements: Premium AI and absence SMS; Basic/Standard/Coaching denial.
- PII/secret redaction in logs, audit events and error responses.
- Backup restore evidence, rollback rehearsal, monitoring alerts.

Security sign-off remains blocked on legal/consent review, provider DPAs, and a staging environment.

## 5. Go-live checklist

- [ ] Owner approves hosting, region, budget and providers
- [ ] Staging deployment and OCE-84/86/87 evidence
- [ ] OCE-88 measured restore drill
- [ ] Template copy and consent/legal approval
- [ ] AI contract/privacy/audit approval
- [ ] UAT and security sign-off
- [ ] Rollback rehearsal and on-call runbook
- [ ] Go/no-go decision recorded

## 6. External dependencies

Hosting account/budget, provider credentials and DPAs, staging environment, PostgreSQL backup target, domain/TLS, legal/consent approval, and owner go/no-go.
