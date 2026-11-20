# Production Configuration and Secrets (OCE-90)

**Provider-neutral.** No hosting provider, account or secret is selected or configured here.

## 1. Required configuration names

Core:

- `DJANGO_SETTINGS_MODULE=config.settings.production`
- `DJANGO_SECRET_KEY` (non-default, >=50 chars)
- `DJANGO_ALLOWED_HOSTS` (no `*`)
- `DJANGO_DEBUG=False`
- `DATABASE_URL` (PostgreSQL 16 only)
- `REDIS_BROKER_URL`
- `REDIS_CACHE_URL`
- `STORAGE_BACKEND_TYPE` (`local` or `s3`)
- `DEFAULT_FROM_EMAIL`

Conditional:

- SMTP/Brevo: `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`
- S3/private storage: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_STORAGE_BUCKET_NAME`, optional endpoint/region
- MuthoSMS: `SMS_BACKEND=muthosms`, `MUTHOSMS_API_URL` (may contain the key; never log/copy it)
- AI remains mock/provider-neutral until an owner decision

## 2. Validation

```bash
cd backend
python manage.py check_production_environment
python manage.py check --deploy --settings=config.settings.production
python manage.py check_db --wait 30
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py showmigrations --plan
```

`check_production_environment` prints only missing **names**, never values. Production settings independently reject debug mode, wildcard hosts, short/default secret keys and SQLite.

## 3. Secret rules

- Secrets live only in the deployment secret manager/environment; never in Git, images, logs, screenshots or PRs.
- Use distinct staging/production credentials.
- Restrict secret access to deployment and on-call operators.
- Rotate compromised credentials immediately and revoke sessions/tokens.
- `backend/.env` is local-only and ignored; `.env.example` contains placeholders only.

## 4. Infrastructure expectations

- PostgreSQL 16, private network, automated backups, restore-tested.
- Redis broker with persistence/noeviction; separate cache instance/role.
- Celery worker(s) and beat under a supervisor (systemd/container).
- Reverse proxy/TLS, request-size limits, timeouts, health checks.
- Private object storage for notes/documents; no public URLs.
- Health probes: `/health/live`, `/health/ready`, `/health/celery`, `/health/cache`, `/health/services`.

## 5. Verification status

Repository-level validation and tests are local only. Actual production secrets, TLS, network, provider credentials and deployment remain owner/hosting decisions and are not configured.
