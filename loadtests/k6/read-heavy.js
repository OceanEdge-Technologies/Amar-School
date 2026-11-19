import { check, sleep } from 'k6';
import { get } from './common.js';

export const options = {
  scenarios: {
    reads: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '1m', target: Number(__ENV.VUS || 10) },
        { duration: '3m', target: Number(__ENV.VUS || 10) },
        { duration: '1m', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:teachers}': ['p(95)<2000'],
    'http_req_duration{endpoint:students}': ['p(95)<2000'],
    'http_req_duration{endpoint:reports}': ['p(95)<5000'],
  },
};

const month = __ENV.REPORT_MONTH || '2026-10';

export default function () {
  const reads = [
    get('/teachers/?limit=50', 'teachers'),
    get('/students/?limit=50', 'students'),
    get('/attendance/summary/', 'attendance-summary'),
    get(`/reports/attendance/monthly/?month=${month}`, 'reports'),
    get('/reports/summary/', 'reports-summary'),
  ];

  for (const response of reads) {
    check(response, { 'read 200': (r) => r.status === 200 });
  }

  sleep(1);
}
