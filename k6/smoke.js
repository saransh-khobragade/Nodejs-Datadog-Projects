import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const GRAPHQL_URL = `${BASE_URL}/graphql`;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: {
    checks: ['rate==1.0'],
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { 'REST health 200': (r) => r.status === 200 });

  const users = http.get(`${BASE_URL}/api/users`);
  check(users, { 'REST users 200': (r) => r.status === 200 });

  const order = http.post(
    `${BASE_URL}/api/orders`,
    JSON.stringify({ amount: 10, currency: 'usd' }),
    { headers: JSON_HEADERS }
  );
  check(order, { 'REST order 201': (r) => r.status === 201 });

  const gqlUsers = http.post(
    GRAPHQL_URL,
    JSON.stringify({ query: `query { users { id name } }` }),
    { headers: JSON_HEADERS }
  );
  check(gqlUsers, {
    'GraphQL users 200': (r) => r.status === 200,
    'GraphQL users data': (r) => JSON.parse(r.body).data?.users?.length > 0,
  });

  const gqlOrder = http.post(
    GRAPHQL_URL,
    JSON.stringify({
      query: `mutation Create($input: CreateOrderInput!) {
        createOrder(input: $input) { id status }
      }`,
      variables: { input: { amount: 25, currency: 'eur' } },
    }),
    { headers: JSON_HEADERS }
  );
  check(gqlOrder, {
    'GraphQL order created': (r) =>
      JSON.parse(r.body).data?.createOrder?.status === 'created',
  });
}
