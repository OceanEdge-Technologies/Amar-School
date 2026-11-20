# Reproducible Load-Test Data (OCE-84)

The seeder creates an isolated tenant whose code must start with `loadtest-`.

```bash
cd backend
python manage.py seed_loadtest_data \
  --code loadtest-school \
  --students 200 \
  --classes 10 \
  --periods 8 \
  --days 20
```

It creates:

- an active academic year/classes/periods;
- head teacher, teacher and authorized-staff memberships;
- students with guardian contacts and active enrollments;
- one month of period-1 attendance records with mixed statuses.

Never run against production. `--reset` deletes only the matching `loadtest-` institution and requires `--confirm-reset`. Use a dedicated database/schema for load tests.

The seeded staff users use the development PIN `1357`; change it outside local/staging testing.
