import type { MetricDefinition } from './types';

/** Application metrics — backend-neutral names only */
export const METRICS = {
  HTTP_REQUESTS: {
    name: 'http.requests',
    type: 'counter',
    description: 'Total HTTP requests',
    labelKeys: ['method', 'status', 'route'],
  },
  HTTP_RESPONSE_TIME: {
    name: 'http.response_time',
    type: 'histogram',
    description: 'HTTP response time in milliseconds',
    labelKeys: ['method', 'status', 'route'],
  },
  HTTP_ACTIVE_REQUESTS: {
    name: 'http.active_requests',
    type: 'gauge',
    description: 'In-flight HTTP requests',
    labelKeys: ['method'],
  },
  API_USERS_FETCHED: {
    name: 'api.users.fetched',
    type: 'counter',
    description: 'User list fetches',
    labelKeys: ['source'],
  },
  API_PRODUCTS_FETCHED: {
    name: 'api.products.fetched',
    type: 'counter',
    description: 'Product list/item fetches',
    labelKeys: ['source'],
  },
  API_ORDERS_CREATED: {
    name: 'api.orders.created',
    type: 'counter',
    description: 'Orders created',
    labelKeys: ['currency'],
  },
  API_ORDER_VALUE: {
    name: 'api.order_value',
    type: 'histogram',
    description: 'Monetary value of created orders',
    labelKeys: ['currency', 'source'],
    buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000],
  },
  GRAPHQL_OPERATIONS: {
    name: 'graphql.operations',
    type: 'counter',
    description: 'GraphQL operations executed',
    labelKeys: ['operation', 'type', 'status'],
  },
  GRAPHQL_OPERATION_TIME: {
    name: 'graphql.operation_time',
    type: 'histogram',
    description: 'GraphQL operation duration in milliseconds',
    labelKeys: ['operation', 'type'],
  },
  GRAPHQL_FIELD_TIME: {
    name: 'graphql.field_time',
    type: 'histogram',
    description: 'GraphQL per-field resolver duration in milliseconds',
    labelKeys: ['parentType', 'field'],
  },
  GRAPHQL_ACTIVE_OPERATIONS: {
    name: 'graphql.active_operations',
    type: 'gauge',
    description: 'In-flight GraphQL operations',
    labelKeys: [],
  },
  GRAPHQL_ERRORS: {
    name: 'graphql.errors',
    type: 'counter',
    description: 'GraphQL operations that returned errors',
    labelKeys: ['operation', 'type', 'phase'],
  },
  HTTP_REQUEST_SIZE: {
    name: 'http.request_size',
    type: 'histogram',
    description: 'HTTP request body size in bytes',
    labelKeys: ['method', 'route'],
    buckets: [64, 256, 1024, 4096, 16384, 65536, 262144, 1048576],
  },
  HTTP_RESPONSE_SIZE: {
    name: 'http.response_size',
    type: 'histogram',
    description: 'HTTP response body size in bytes',
    labelKeys: ['method', 'route', 'status'],
    buckets: [64, 256, 1024, 4096, 16384, 65536, 262144, 1048576],
  },
  HTTP_ERRORS: {
    name: 'http.errors',
    type: 'counter',
    description: 'HTTP error responses (4xx/5xx)',
    labelKeys: ['method', 'route', 'status', 'type'],
  },
  APP_INFO: {
    name: 'app.info',
    type: 'gauge',
    description: 'Application build info (always 1, dimensions in labels)',
    labelKeys: ['version', 'runtime'],
  },
  APP_UPTIME: {
    name: 'app.uptime_seconds',
    type: 'gauge',
    description: 'Process uptime in seconds (per replica); drops on restart',
    labelKeys: [],
  },
} as const satisfies Record<string, MetricDefinition>;

export type MetricKey = keyof typeof METRICS;

export function getMetricDefinition(key: MetricKey): MetricDefinition {
  return METRICS[key];
}
