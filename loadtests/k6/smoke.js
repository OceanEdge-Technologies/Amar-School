import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, get } from './common.js';

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: {
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const live = http.get(`${BASE_URL.replace(/\/api\/v1$/, '')}/health/live`);
  check(live, { 'health live 200': (r) => r.status === 200 });

  const teachers = get('/teachers/', 'teachers');
  check(teachers, { 'teachers 200': (r) => r.status === 200 });

  sleep(1);
}
