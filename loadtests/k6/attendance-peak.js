import { check, sleep } from 'k6';
import { post } from './common.js';

export const options = {
  scenarios: {
    attendance_peak: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: Number(__ENV.VUS || 20) },
        { duration: '2m', target: Number(__ENV.VUS || 20) },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:attendance-bulk}': ['p(95)<3000'],
  },
};

const records = JSON.parse(__ENV.RECORDS_JSON || '[]');

export default function () {
  const payload = {
    attendance_date: __ENV.ATTENDANCE_DATE,
    class_id: __ENV.CLASS_ID,
    period_id: __ENV.PERIOD_ID,
    records,
  };

  const response = post('/attendance/bulk/', payload, 'attendance-bulk');
  check(response, {
    'bulk recorded': (r) => r.status === 200 || r.status === 201,
  });

  sleep(1);
}
