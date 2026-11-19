import { check, sleep } from 'k6';
import { get } from './common.js';

export const options = {
  scenarios: {
    report_reads: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 10),
      duration: __ENV.DURATION || '3m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:monthly-report}': ['p(95)<5000'],
  },
};

const month = __ENV.REPORT_MONTH || '2026-10';

export default function () {
  const response = get(`/reports/attendance/monthly/?month=${month}`, 'monthly-report');
  check(response, { 'monthly report 200': (r) => r.status === 200 });
  sleep(1);
}
