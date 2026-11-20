import { check, sleep } from 'k6';
import { post } from './common.js';

// Safeguard: this scenario is only for mock/console SMS staging.
if (__ENV.CONFIRM_MOCK_SMS !== 'YES') {
  throw new Error('Set CONFIRM_MOCK_SMS=YES and SMS_BACKEND=console; never run against a live provider.');
}

export const options = {
  scenarios: {
    notification_dispatch: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 5),
      duration: __ENV.DURATION || '2m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:sms-send}': ['p(95)<2000'],
  },
};

const phone = __ENV.TEST_RECIPIENT_PHONE;
const text = __ENV.MESSAGE_TEXT || 'Amar School load-test message';

export default function () {
  const response = post(
    `/institutions/${__ENV.INSTITUTION_ID}/sms/send/`,
    { recipient_phone: phone, message_text: text, purpose: 'SYSTEM' },
    'sms-send',
  );
  check(response, { 'sms accepted': (r) => r.status === 201 });
  sleep(1);
}
