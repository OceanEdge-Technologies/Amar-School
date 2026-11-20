# OCE-55 — Safe Provider Smoke Test

**Use only owner-controlled test contacts. Never run this from CI. Never run bulk or unsolicited sends.**

## Preconditions

- `backend/.env` contains the real provider values and is ignored/untracked.
- Choose one owner-controlled Bangladeshi number and one owner-controlled inbox.
- Run from `backend/` with the development settings.
- Confirm `SMS_BACKEND` is correct; `console` does not send real SMS.
- Do not paste credentials into shell history, tickets or chat.

## SMS — one message only

1. Set `SMS_BACKEND=muthosms` (and keep the configured `MUTHOSMS_API_URL`) in `backend/.env`.
2. Send **one** message to the owner-controlled number through the existing service, not a bulk helper:

```bash
python manage.py shell -c "
from apps.common.notifications.services import SMSService
from apps.common.notifications.models import SMSPurpose
from apps.institutions.models import Institution
inst = Institution.objects.get(code='<TEST_INSTITUTION_CODE>')
SMSService.send_single_sms(
    recipient_phone='<OWNER_TEST_NUMBER>',
    message_text='Amar School smoke test',
    purpose=SMSPurpose.SYSTEM,
    institution=inst,
    idempotency_key='smoke-test-once-<YYYYMMDD>',
    is_async=False,
)
"
```

3. Verify the `SMSMessage` ledger row is `DELIVERED` or record the safe failure code.
4. Check the provider dashboard only if needed; never record the URL/key.
5. Re-running the same idempotency key must not send a second message.

## Email — one message only

1. Confirm `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` and `DEFAULT_FROM_EMAIL` are loaded (do not print values).
2. Send one message to the owner inbox:

```bash
python manage.py shell -c "
from apps.common.notifications.smtp import SMTPEmailProvider
result = SMTPEmailProvider().send_email(
    to_email='<OWNER_TEST_EMAIL>',
    subject='Amar School smoke test',
    body='One-message provider smoke test.',
)
print(result.success, result.status, result.error_code or '')
"
```

3. Verify delivery and that no credentials/URLs appear in logs.

## Rollback

- Set `SMS_BACKEND=console` after the test.
- Do not delete delivery/audit ledger rows.

## Not covered here

- Bulk sends, campaigns, or all-guardian dispatch.
- Production provider selection or credentials.
- Template copy approval or consent/legal policy.
