# Amar School — Final Owner Engineering Handoff

**Repository:** `OceanEdge-Technologies/Amar-School`
**Verified main:** `d01ad9f` (M9 local artifacts merged)
**Status:** Deployed to a staging-designated VPS at `https://160-25-5-66.sslip.io`.
Measured load, health checks and a real restore drill pass. Not yet production:
no domain/DNS, no off-host backups, no provider failure drills, no human UAT/security sign-off.

No hosting provider, paid resource, production credential, real SMS/email or paid AI provider is configured or used by this handoff.

---

## 1. Local setup and startup

### Option A — Docker Compose

From the repository root:

```bash
cp .env.example .env          # if not already present; never commit .env
docker compose up -d
docker compose ps
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_loadtest_data --code loadtest-school --students 50
```

Backend: `http://127.0.0.1:8000`
Frontend is separate (below). Health: `curl http://127.0.0.1:8000/health/ready`

### Option B — Host backend with local PostgreSQL/Redis

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp ../.env.example .env       # if needed; keep real secrets local
python manage.py check
python manage.py check_db
python manage.py migrate
python manage.py runserver 0.0.0.0:8000
```

PostgreSQL 16 and Redis broker/cache (6379/6380) must be running. Celery:

```bash
celery -A config worker --concurrency=2 -l INFO -Q high_priority,default,bulk,batch
celery -A config beat -l INFO
```

### Frontend

```bash
cd frontend
corepack pnpm install         # or pnpm install
cp .env.example .env.local
# Set NEXT_PUBLIC_API_URL AND NEXT_PUBLIC_API_BASE_URL to http://localhost:8000/api/v1
# Set NEXT_PUBLIC_ENABLE_MOCK_FIXTURES=false for live APIs
pnpm dev
```

**API base URL:** `api/client.ts` and the document upload service read
`NEXT_PUBLIC_API_BASE_URL` (the canonical name in `.env.example`). The legacy
`NEXT_PUBLIC_API_URL` remains supported as a fallback, so existing local
`.env.local` files keep working.

---

## 2. Environment and configuration

Use `backend/.env.example` for names only. Real values remain in the local `.env` (ignored) or deployment secret manager.

Core: `DJANGO_SETTINGS_MODULE`, `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `REDIS_BROKER_URL`, `REDIS_CACHE_URL`, `STORAGE_BACKEND_TYPE`, `DEFAULT_FROM_EMAIL`.

Providers: `SMS_BACKEND` (`console`/`muthosms`), `MUTHOSMS_API_URL`; `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`; `AI_PROVIDER_TYPE=mock`.

Production names/validation: `docs/PRODUCTION_CONFIGURATION.md`. Never paste values into logs, tickets or Git. `backend/.env` is ignored and untracked.

---

## 3. Database setup and migrations

```bash
cd backend
python manage.py migrate
python manage.py makemigrations --check --dry-run
python manage.py showmigrations --plan
```

Local/staging seed data:

```bash
python manage.py seed_loadtest_data --code loadtest-school --students 50
# Reset only the loadtest tenant (requires explicit confirmation):
python manage.py seed_loadtest_data --code loadtest-school --reset --confirm-reset
```

This creates a `loadtest-` school, staff accounts, students, guardians, enrollment and attendance. Never run against production.

---

## 4. Tests and quality gates

Backend:

```bash
cd backend
pytest
pytest --cov
ruff check .
ruff format --check .
python manage.py makemigrations --check --dry-run
```

Frontend:

```bash
cd frontend
pnpm test
pnpm type-check
pnpm lint
pnpm format
pnpm build
```

Verified on linked main during handoff: backend 1049 passed/1 skipped with local Redis; frontend 380 tests, type/lint/format/build pass.

---

## 5. Demo/test accounts

For the complete UI walkthrough (registration, Head Teacher, Teacher, Authorized Staff, Student), use:

```bash
docker compose exec backend python manage.py seed_demo_data
```

See [UI_TEST_WALKTHROUGH.md](UI_TEST_WALKTHROUGH.md) for copy-paste steps and data.

`seed_loadtest_data` (development/staging only, institution code `loadtest-school`) creates the following staff accounts:

| Role | Phone | PIN |
| :--- | :--- | :--- |
| Head Teacher | `01700100001` | `246810` |
| Teacher | `01700100002` | `246810` |
| Authorized Staff | `01700100003` | `246810` |

Students are created with synthetic authentication identities and guardian contacts; use staff screens to manage them. Do not use these credentials in production.

### Platform owner access (full access)

Owner capabilities (`/platform/plans/`, `/platform/institutions/`, all audit
logs and every institution) require a Django **superuser or staff** account
(D58/AUTHZ-010). Create one interactively:

```bash
cd backend
python manage.py createsuperuser --phone_number 017XXXXXXXX --name "Owner"
# Enter a strong 4-8 digit PIN when prompted for the password.
```

To promote an existing account instead:

```bash
cd backend
python manage.py shell -c "
from apps.users.models import User, UserStatus
u = User.objects.get(phone_number='+88017XXXXXXXX')
u.is_staff = True
u.is_superuser = True
u.status = UserStatus.ACTIVE
u.save(update_fields=['is_staff', 'is_superuser', 'status', 'updated_at'])
"
```

Never commit owner PINs or production phone numbers. Rotate the PIN after
first login and enable the deployment's secret/backup controls.

---

## 6. Manual workflows by role

**Head Teacher / Coaching Director:** login/OTP/PIN reset; academic year and classes; student/teacher create/edit; enrollment/promotion; attendance and correction; leave approval; exams/results approval/publication; notes/documents; reports; subscriptions/entitlements; audit; settings.

**Assistant Head Teacher:** represented as `HEAD_TEACHER` + designation; verify role-equivalent screens and no separate auth role.

**Authorized Staff:** student/teacher management; restricted document view/upload; membership operations; no leadership creation or document deletion.

**Teacher:** read faculty/student directory; attendance/marks/exams; notes/feedback; no teacher/student mutation; no guardian notifications to self.

**Student:** own profile, attendance, published results and optional contact phone; no cross-student or directory access.

Notifications: parent/guardian only. Student contact phone is never a recipient, fallback or deduplication key.

---

## 7. SMS, email and AI

- **SMS:** `SMS_BACKEND=console` for safe local testing; `muthosms` only with owner-controlled number and `MUTHOSMS_API_URL`. MuthoSMS GET adapter validates `8801XXXXXXXXX`, requires JSON `result == "Success"`, and redacts URLs/errors.
- **Email:** Brevo SMTP via `EMAIL_HOST`/TLS/credentials; console/locmem for tests. See `docs/OCE55_PROVIDER_SMOKE_TEST.md` for one-message owner-only smoke tests.
- **AI:** provider-neutral mock only; MCQ, short-answer and note analysis behind Premium `ai_tools`. No production provider selected. Production contract/privacy/audit packet: `docs/OCE54_AI_CONTRACT_DECISION_PACKET.md`.
- **Templates:** Bangla/English drafts in `docs/OCE55_TEMPLATE_REVIEW_PACKET.md`; **not approved for production**.
- Never send bulk or unsolicited messages. No real provider calls in CI/tests.

---

## 8. Backup, monitoring and incidents

```bash
# Backup (non-production target; requires confirmation)
DATABASE_URL=... BACKUP_DIR=... CONFIRM_BACKUP=YES ./scripts/backup_postgres.sh
BACKUP_FILE=... ./scripts/verify_backup.sh
# Restore only into a separate non-production database
RESTORE_DATABASE_URL=... BACKUP_FILE=... CONFIRM_RESTORE=YES ./scripts/restore_postgres.sh

BASE_URL=https://host/api/v1 ./scripts/check_operational_health.sh
```

Runbooks: `docs/BACKUP_RESTORE_RUNBOOK.md`, `docs/MONITORING_ALERTING_INCIDENT_RUNBOOK.md`, `docs/M8_FAILURE_INJECTION_EVIDENCE.md`. systemd backup units: `deploy/systemd/`.

No restore drill, monitoring provider, alert route or incident drill has been executed.

---

## 9. Deployment and rollback

Provider-neutral architecture: `docs/M9_HOSTING_AND_DEPLOYMENT_ARCHITECTURE.md`.

```bash
cd backend
python manage.py check_production_environment
DJANGO_SETTINGS_MODULE=config.settings.production ./scripts/preflight_release.sh
# after deploy:
BASE_URL=https://host/api/v1 ./scripts/verify_release_health.sh
# before release:
PREVIOUS_IMAGE=... BACKUP_FILE=... ./scripts/check_rollback_readiness.sh
```

Release/migration/rollback: `docs/RELEASE_AND_ROLLBACK_RUNBOOK.md`. No deployment, registry, migrations on staging or rollback rehearsal has been performed.

---

## 10. Known limitations and owner decisions

- M8 staging evidence outstanding: load/latency/capacity, failure injection, restore drill, RPO/RTO.
- M9 staging/production outstanding: hosting/region/budget, PostgreSQL/Redis/storage, TLS/DNS, secrets.
- Provider decisions: SMS/email/AI vendors, credentials and DPAs.
- OCE-55 templates draft; consent/legal review outstanding; guardian push/in-app semantics unresolved.
- OCE-54 production HTTP contract, privacy/retention and AI audit events unresolved.
- Student contact phone is separate from authentication; a student without a real auth phone cannot log in.
- Student CSV export is not implemented; import supports `contact_phone`.
- Frontend API env names are normalized; `NEXT_PUBLIC_API_BASE_URL` is canonical.
- No external staging/security/UAT/sign-off evidence exists.

---

## 11. Staging and production prerequisites

**Staging:** provider/region, PostgreSQL 16, separate Redis broker/cache, Celery worker/beat, private object storage, TLS/DNS, secret manager, representative seeded tenants, non-production restore target, monitoring.

**Production:** all staging evidence, owner-approved RPO/RTO and provider contracts, legal/consent/templates, AI policy, UAT/security sign-off, rollback rehearsal, go/no-go approval.

---

## 12. Personal UAT checklist (priority order)

**P0 — must pass**
1. Login/OTP/PIN reset; expired/revoked session.
2. Tenant isolation: cross-tenant 404/403; no PII leakage.
3. Student/teacher create/edit/deactivate; contact phone optional; guardian-only notifications.
4. Attendance + approved-leave suppression; result publication and exactly-once SMS (mock provider).
5. Roles: Teacher read-only, Student self-only, Authorized Staff limits.
6. Backup verify + non-production restore drill; rollback readiness.

**P1 — should pass**
7. Imports (students/teachers), CSV validation and duplicate handling.
8. Notes/documents private upload/download/delete restrictions.
9. Exams/results, reports, entitlements, analytics.
10. AI Premium gate + entitlement error; no content leakage.
11. Monitoring/health/queue/outbox/alert behavior.
12. Responsive/mobile, Bangla/English, accessibility.

**P2 — polish**
13. Empty/loading/error/retry states; long Bangla text; navigation.

### Bug report format

```
Title:
Severity: P0/P1/P2
Role/institution:
Preconditions:
Steps:
Expected:
Actual:
Screenshots/log reference (no secrets):
Tenant/record IDs:
Browser/device:
Reproducible: yes/no
```

---

## 13. Start testing now

**Deployed staging:** open `https://160-25-5-66.sslip.io`, institution
`loadtest-school`, phone `01700100001`, PIN `246810`.

**Local:**
```bash
# backend + dependencies
docker compose up -d
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_loadtest_data --code loadtest-school --students 50
```

# frontend
cd frontend && cp .env.example .env.local
# set NEXT_PUBLIC_API_URL and NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
pnpm dev
```

Log in at the frontend with `01700100001` / `246810`, institution `loadtest-school`, and begin the P0 checklist. Keep SMS in console mode; never send real messages during initial UAT.

## 14. Deployed staging status (2026-11-22)

- URL: `https://160-25-5-66.sslip.io` (Let's Encrypt TLS, Caddy)
- Host: 2 vCPU / 3.9 GB / 50 GB, Ubuntu 24.04, single host (no HA)
- Health: all five probes 200; `check --deploy` clean
- Load: 10 VUs, 5 min — 4690 requests, 0% failures, p95 572 ms
- Backup: nightly 02:30 UTC timer; restore drill 4 s, verified 1/53/50 rows
- Monitoring: 5-minute health timer, journal logging only
- Credentials: seed PIN is `246810`

Not done: real domain, off-host backups, staging outage/provider drills,
SMS/email provider throughput, human UAT, security sign-off, go/no-go.
