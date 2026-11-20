# Notification Throughput Harness (OCE-86)

**Mock/console providers only. Never run against a live SMS provider.**

Prerequisites:

- Staging/isolated environment with `SMS_BACKEND=console` (or mock).
- One owner-controlled test number in `TEST_RECIPIENT_PHONE`.
- Valid staff token and institution ID.
- Monitoring for API latency, SMS ledger rows, queue depth and worker errors.

Run:

```bash
k6 run loadtests/k6/notifications.js \
  -e BASE_URL=https://staging.example/api/v1 \
  -e TOKEN=... \
  -e INSTITUTION_ID=... \
  -e TEST_RECIPIENT_PHONE=8801XXXXXXXXX \
  -e CONFIRM_MOCK_SMS=YES \
  -e VUS=5 -e DURATION=2m
```

The script refuses to run without `CONFIRM_MOCK_SMS=YES`. It creates one message per iteration; no bulk endpoint. Record exact commit, dataset, VUs/duration and server metrics. Do not claim provider throughput from mock results. Real provider throughput/retry behaviour remains an external staging test.
