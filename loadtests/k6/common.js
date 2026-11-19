import http from 'k6/http';

export const BASE_URL = __ENV.BASE_URL;
export const TOKEN = __ENV.TOKEN;
export const INSTITUTION_ID = __ENV.INSTITUTION_ID;

export function headers(extra = {}) {
  return {
    Authorization: `Bearer ${TOKEN}`,
    'X-Institution-ID': `${INSTITUTION_ID}`,
    Accept: 'application/json',
    ...extra,
  };
}

export function get(path, tag) {
  return http.get(`${BASE_URL}${path}`, {
    headers: headers(),
    tags: { endpoint: tag || path },
  });
}

export function post(path, body, tag) {
  return http.post(`${BASE_URL}${path}`, JSON.stringify(body), {
    headers: headers({ 'Content-Type': 'application/json' }),
    tags: { endpoint: tag || path },
  });
}

export function assertOk(response, label) {
  if (response.status !== 200) {
    throw new Error(`${label} failed: HTTP ${response.status}`);
  }
  return response;
}
