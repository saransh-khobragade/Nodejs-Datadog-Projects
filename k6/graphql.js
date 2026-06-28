import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const GRAPHQL_URL = `${BASE_URL}/graphql`;
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const CURRENCIES = ['usd', 'eur', 'gbp'];

const USERS_QUERY = JSON.stringify({
  query: `query Users { users { id name } }`,
});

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

function noGraphqlErrors(res) {
  try {
    return !JSON.parse(res.body).errors;
  } catch (_e) {
    return false;
  }
}

export default function () {
  const usersRes = http.post(GRAPHQL_URL, USERS_QUERY, { headers: JSON_HEADERS });
  check(usersRes, {
    'users status 200': (r) => r.status === 200,
    'users no errors': noGraphqlErrors,
  });

  const currency = CURRENCIES[Math.floor(Math.random() * CURRENCIES.length)];
  const createOrder = JSON.stringify({
    query: `mutation Create($input: CreateOrderInput!) {
      createOrder(input: $input) { id status currency }
    }`,
    variables: {
      input: { amount: Math.round(Math.random() * 1000) / 10, currency },
    },
  });

  const orderRes = http.post(GRAPHQL_URL, createOrder, { headers: JSON_HEADERS });
  check(orderRes, {
    'order status 200': (r) => r.status === 200,
    'order created': (r) => {
      try {
        return JSON.parse(r.body).data?.createOrder?.status === 'created';
      } catch (_e) {
        return false;
      }
    },
  });

  sleep(1);
}
