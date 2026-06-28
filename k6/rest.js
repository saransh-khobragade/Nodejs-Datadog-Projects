import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const CURRENCIES = ['usd', 'eur', 'gbp'];

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 20 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const users = http.get(`${BASE_URL}/api/users`);
  check(users, { 'users 200': (r) => r.status === 200 });

  const currency = CURRENCIES[Math.floor(Math.random() * CURRENCIES.length)];
  const order = http.post(
    `${BASE_URL}/api/orders`,
    JSON.stringify({ amount: Math.round(Math.random() * 1000) / 10, currency }),
    { headers: JSON_HEADERS }
  );
  check(order, { 'order 201': (r) => r.status === 201 });

  sleep(1);
}
