# VPS Deployment Runbook (OCE-89 / OCE-91)

**Host:** `160.25.5.66` (`amarschool`), Ubuntu 24.04, 2 vCPU / 3.9 GB RAM / 50 GB disk.
**Hostname:** `amarschool.oceanedgetech.com` (`SITE_ADDRESS` in `deploy/.env`).
**Status:** single-host, no HA. Daily backups; restore drill required before go-live.

## 1. What runs where

```
Caddy :80/:443  ──►  /api,/health,/admin  ──►  Gunicorn (Django, 3 workers)
                ──►  /static, /media     ──►  shared volumes
                ──►  everything else     ──►  Next.js :3000

db (PostgreSQL 16) · redis_broker · redis_cache · celery_worker · celery_beat
```

Ports 5432/6379/8000/3000 are **not** published to the host. Only 22/80/443 are open.

## 2. First-time setup

```bash
ssh -i ~/.ssh/amar_vps root@160.25.5.66

apt-get update
apt-get install -y docker.io docker-compose-v2 ufw fail2ban rsync jq
systemctl enable --now docker

ufw default deny incoming && ufw allow 22,80,443/tcp && ufw --force enable

mkdir -p /opt/amar-school /var/backups/amar-school
# copy the repository to /opt/amar-school (rsync from a workstation)
```

## 3. Configuration

```bash
cd /opt/amar-school/deploy
cp env.production.example .env
chmod 600 .env
# set DJANGO_SECRET_KEY (>=50 chars), POSTGRES_PASSWORD, hosts, PUBLIC_BASE_URL

# provider credentials only, never committed:
cat > providers.env <<'EOF'
EMAIL_HOST=...
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=...
EMAIL_HOST_PASSWORD=...
MUTHOSMS_API_URL=...
EOF
chmod 600 providers.env
```

Generate the secret:

```bash
openssl rand -base64 48 | tr -d '\n' | sed 's/^/DJANGO_SECRET_KEY=/'
```

## 4. Build and start

```bash
cd /opt/amar-school/deploy
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
docker compose -f docker-compose.prod.yml ps
```

Frontend `NEXT_PUBLIC_*` values are compiled at build time — changing
`PUBLIC_BASE_URL` or the domain requires rebuilding the `frontend` image.

## 5. Migrate, seed, verify

```bash
cd /opt/amar-school/deploy
docker compose -f docker-compose.prod.yml exec backend python manage.py migrate
docker compose -f docker-compose.prod.yml exec backend python manage.py check_production_environment
docker compose -f docker-compose.prod.yml exec backend python manage.py seed_loadtest_data --code loadtest-school --students 50

curl -s -o /dev/null -w '%{http_code}\n' https://amarschool.oceanedgetech.com/health/ready
```

## 6. Backups and restore drills

```bash
install -m 0644 deploy/systemd/amar-school-backup.* /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now amar-school-backup.timer

/opt/amar-school/deploy/backup.sh
/opt/amar-school/deploy/restore_drill.sh     # scratch DB, measured, then dropped
```

Backups land in `/var/backups/amar-school`, retention 14 days, checksummed and
structure-verified with `pg_restore --list`. Copy them off-host for real
disaster recovery (see the runbook in `docs/BACKUP_RESTORE_RUNBOOK.md`).

## 7. Release and rollback

```bash
git -C /opt/amar-school fetch origin && git -C /opt/amar-school checkout <sha>
cd /opt/amar-school/deploy
./backup.sh                                   # pre-deploy backup
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml exec backend python manage.py migrate --plan
docker compose -f docker-compose.prod.yml exec backend python manage.py migrate
docker compose -f docker-compose.prod.yml up -d
curl -fsS https://amarschool.oceanedgetech.com/health/services
```

Rollback: check out the previous commit, rebuild/`up -d`; restore the pre-deploy
backup only if the new schema is incompatible. No destructive reverse migrations.

## 8. Security notes

- SSH is key-only; the deploy key is `~/.ssh/amar_vps` on the owner workstation.
- Rotate the provider-console root password; it was shared in chat.
- Secrets live only in `deploy/.env` and `deploy/providers.env` (mode 600).
- `check_production_environment` validates names only; it never prints values.

## 9. Verified deployment evidence (2026-11-22, staging designation)

Environment: Ubuntu 24.04, 2 vCPU, 3.9 GB RAM, 50 GB disk, single host, no HA.
Public origin: `https://160-25-5-66.sslip.io` (Let's Encrypt certificate issued by Caddy).

| Check | Result |
| :--- | :--- |
| TLS | Certificate obtained successfully (Caddy/ACME) |
| `/health/live`, `/health/ready`, `/health/celery`, `/health/cache`, `/health/services` | All HTTP 200 |
| `manage.py check --deploy` | No issues |
| `check_production_environment` | Passed (names only, no values printed) |
| Login via public URL (`01700100001`) | 200, HEAD_TEACHER membership, 50 students listed |
| Anonymous `/students/` | 401 |
| Teacher `/reports/attendance/monthly/` | 403 |
| Staff `/reports/attendance/monthly/` | 403 |
| Backend/frontend CI on deployed commit | 4/4 green |

### Measured load (k6 v2.4.0, seeded 50-student tenant)

| Scenario | VUs | Requests | Failures | Latency |
| :--- | :--- | :--- | :--- | :--- |
| read-heavy (5 min ramp) | 10 | 4690 | 0.00% | avg 319 ms, p95 572 ms, max 1.13 s |
| teachers endpoint | 10 | — | — | p95 538 ms |
| students endpoint | 10 | — | — | p95 667 ms |
| reports endpoint | 10 | — | — | p95 576 ms |
| monthly report (2 min) | 5 | 509 | 0.00% | avg 185 ms, p95 268 ms |

These are measurements of **this** host with a 50-student seed. They are not a
capacity guarantee for approved peak load (2–3× expected peak with attendance
spikes remains unmeasured).

### Backup and restore (OCE-88)

- `deploy/backup.sh` wrote and structure-verified a custom-format dump.
- `deploy/restore_drill.sh` restored it into a scratch database in **4 seconds**
  and verified 1 institution / 53 users / 50 students, then dropped the scratch DB.
- `amar-school-backup.timer` runs daily at 02:30 UTC; `amar-school-health.timer`
  probes all five endpoints every 5 minutes and logs failures to the journal.
- Off-host copy of backups is still outstanding.

### Notification scenario (mock provider)

| Metric | Result |
| :--- | :--- |
| Accepted dispatches | 20 (the configured `sms_dispatch` limit of 20/hour) |
| Remaining requests | HTTP 429, retry after ~59 minutes |
| Accepted-request latency | avg 104 ms, p95 158 ms |
| Real messages sent | none (`SMS_BACKEND=console`) |

The 429s are the rate limiter working as designed, not a provider failure.
Provider throughput and failure handling remain unmeasured.

### Rollback rehearsal

| Step | Result |
| :--- | :--- |
| Tag current release as `release-2` | done |
| Deploy previous commit image (`release-1`, 0898a39) | 71 s to containers up |
| Health after switching back | 301 redirect loop |
| Switch back to `release-2` | ready 200 in 15 s; login 200 |

The previous commit predates the forwarded-proto settings, so behind the TLS
proxy it redirect-loops. **Rollback targets must include that fix.** The switch
mechanism itself (tagged images, `up -d`, health gate) is verified; future
pairwise rollbacks between TLS-era releases still need a rehearsal.

## 10. Deployment update (2026-11-23)

- `main` at `02d4506` is deployed (backend + frontend rebuilt, migrations up to date).
- Registration verified end-to-end over HTTPS: OTP request → verify → register
  (user and membership `PENDING`) → login blocked with `ACCOUNT_PENDING` →
  Head Teacher approval → login `200`. Duplicate registration is rejected.
- Seeded accounts use PIN **246810** (the seed command moved to a 6-digit PIN).
- **MuthoSMS config defect found:** `MUTHOSMS_API_URL` still contained the
  provider's sample placeholders (`tono=<...>`, `smsbody=<...>`, `ismask=<...>`,
  `mask=<...>`). Those duplicate the parameters the adapter sends and would
  break or misroute sends. The URL is now reduced to the endpoint plus `token`;
  the adapter supplies `tono`, `smsbody` and `ismask`.
- **SMTP:** the configured `EMAIL_HOST_USER` is a Brevo relay login, not a
  mailbox, so a self-send test is not possible. Both providers therefore remain
  in `console`/`mock` mode until a verified recipient exists.
- The shipped `/` route redirects to `/dashboard` (the design-system galleries
  are no longer served); unauthenticated users are sent to `/login`.

## 11. Domain cutover (`oceanedgetech.com` subdomain)

The public site address is driven by `SITE_ADDRESS`, `PUBLIC_BASE_URL`,
`APP_BASE_URL`, `DJANGO_ALLOWED_HOSTS`, and `DJANGO_CSRF_TRUSTED_ORIGINS`.

1. Point the chosen subdomain at the VPS:
   ```text
   amarschool.oceanedgetech.com  A  160.25.5.66
   ```
   Use DNS-only (no Cloudflare proxy) until Caddy has issued the certificate.
2. In `deploy/.env`:
   ```text
   SITE_ADDRESS=amarschool.oceanedgetech.com
   DJANGO_ALLOWED_HOSTS=amarschool.oceanedgetech.com,160.25.5.66
   DJANGO_CSRF_TRUSTED_ORIGINS=https://amarschool.oceanedgetech.com
   PUBLIC_BASE_URL=https://amarschool.oceanedgetech.com
   APP_BASE_URL=https://amarschool.oceanedgetech.com
   ```
3. Rebuild the frontend (its API URL is baked at build time) and restart:
   ```bash
   docker compose -f docker-compose.prod.yml build frontend backend
   docker compose -f docker-compose.prod.yml up -d
   ```
4. Watch certificate issuance:
   ```bash
   docker compose -f docker-compose.prod.yml logs -f caddy
   ```
5. Update the systemd health probe:
   ```bash
   sed -i 's#BASE_URL=.*#BASE_URL=https://amarschool.oceanedgetech.com#' \
     /etc/systemd/system/amar-school-health.service
   systemctl daemon-reload && systemctl restart amar-school-health.timer
   ```
6. Remove the old `sslip.io` host from `Caddyfile`, `.env`, and the health
   service after the new domain is verified. The old domain then stops being
   served; no DNS deletion is possible because `sslip.io` is a wildcard service.
7. To change to a different subdomain later, update `SITE_ADDRESS` and
   `PUBLIC_BASE_URL` in `deploy/.env`, then rebuild/restart. No Caddyfile edit is
   required.
