import http from 'k6/http';
import { check, sleep } from 'k6';

// Drives all configured pipelines: POST /api/orders with a pipeline id (0..N-1).
// Each pipeline has its own Kafka topic (orders.created.{id}) and RabbitMQ queue
// (orders.enriched.{id}).
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const CURRENCIES = ['usd', 'eur', 'gbp'];
const PIPELINE_COUNT = Number(__ENV.PIPELINE_COUNT || 3);

const INTERVAL = Number(__ENV.INTERVAL || 5);
const VUS = Number(__ENV.VUS || 10);
const DURATION = __ENV.DURATION || '1h';

export const options = {
  scenarios: {
    pipeline_traffic: {
      executor: 'constant-vus',
      vus: VUS,
      duration: DURATION,
    },
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const currency = CURRENCIES[Math.floor(Math.random() * CURRENCIES.length)];
  const amount = Math.round(Math.random() * 100000) / 100;
  const pipeline = (__ITER + __VU) % PIPELINE_COUNT;

  const order = http.post(
    `${BASE_URL}/api/orders`,
    JSON.stringify({ amount, currency, pipeline }),
    { headers: JSON_HEADERS, tags: { pipeline: String(pipeline) } }
  );
  check(order, {
    'order 201': (r) => r.status === 201,
    'pipeline echoed': (r) => {
      try {
        return JSON.parse(r.body).pipelineId === pipeline;
      } catch {
        return false;
      }
    },
  });

  sleep(INTERVAL);
}
