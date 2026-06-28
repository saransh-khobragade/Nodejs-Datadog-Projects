import http from 'k6/http';
import exec from 'k6/execution';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const GRAPHQL_URL = `${BASE_URL}/graphql`;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Tunable via env: RATE (rps), VUS (virtual users), DURATION
const RATE = Number(__ENV.RATE || 100);
const VUS = Number(__ENV.VUS || 10);
const DURATION = __ENV.DURATION || '1m';

// The 5 GraphQL queries fired by this test (named so metrics break down per operation)
const QUERIES = [
  {
    name: 'Users',
    body: { query: 'query Users { users { id name email } }' },
  },
  {
    name: 'User',
    body: {
      query: 'query User($id: ID!) { user(id: $id) { id name email } }',
      variables: { id: '1' },
    },
  },
  {
    name: 'Products',
    body: { query: 'query Products { products { id name price } }' },
  },
  {
    name: 'Product',
    body: {
      query: 'query Product($id: ID!) { product(id: $id) { id name price } }',
      variables: { id: '1' },
    },
  },
  {
    name: 'Orders',
    body: { query: 'query Orders { orders { id amount currency status } }' },
  },
];

export const options = {
  scenarios: {
    graphql_queries: {
      executor: 'constant-arrival-rate',
      rate: RATE,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: VUS,
      maxVUs: VUS,
    },
  },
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
  // Round-robin across the 5 queries for even coverage
  const query = QUERIES[exec.scenario.iterationInTest % QUERIES.length];

  const res = http.post(GRAPHQL_URL, JSON.stringify(query.body), {
    headers: JSON_HEADERS,
    tags: { query: query.name },
  });

  check(
    res,
    {
      'status 200': (r) => r.status === 200,
      'no graphql errors': noGraphqlErrors,
    },
    { query: query.name }
  );
}
