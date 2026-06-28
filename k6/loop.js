import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const GRAPHQL_URL = `${BASE_URL}/graphql`;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Tunable: INTERVAL = seconds to wait between loops, VUS = parallel loopers,
// DURATION = how long to keep looping (e.g. 30m, 2h, 720h for "forever").
const INTERVAL = Number(__ENV.INTERVAL || 5);
const VUS = Number(__ENV.VUS || 1);
const DURATION = __ENV.DURATION || '1h';

export const options = {
  scenarios: {
    steady_traffic: {
      executor: 'constant-vus',
      vus: VUS,
      duration: DURATION,
    },
  },
};

const QUERIES = [
  { name: 'Users', body: { query: 'query Users { users { id name email } }' } },
  { name: 'Products', body: { query: 'query Products { products { id name price } }' } },
  { name: 'Orders', body: { query: 'query Orders { orders { id amount currency status } }' } },
];

// Each iteration hits REST + a rotating GraphQL query, then sleeps INTERVAL seconds.
export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  http.get(`${BASE_URL}/api/users`);
  http.post(
    `${BASE_URL}/api/orders`,
    JSON.stringify({ amount: Math.round(Math.random() * 1000) / 10, currency: 'usd' }),
    { headers: JSON_HEADERS }
  );

  const query = QUERIES[Math.floor(Math.random() * QUERIES.length)];
  const gql = http.post(GRAPHQL_URL, JSON.stringify(query.body), {
    headers: JSON_HEADERS,
    tags: { query: query.name },
  });
  check(gql, { 'graphql 200': (r) => r.status === 200 });

  sleep(INTERVAL);
}
