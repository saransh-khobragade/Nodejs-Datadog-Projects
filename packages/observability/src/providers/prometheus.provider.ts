import {
  Counter,
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from 'prom-client';
import { loadObservabilityConfig, metricLabels } from '../config';
import type {
  MetricDefinition,
  MetricLabels,
  MetricsProvider,
  MetricsScrapeHandler,
} from '../types';

/** Maps canonical names → Prometheus naming conventions */
const PROMETHEUS_NAMES: Record<string, string> = {
  'http.requests': 'http_requests_total',
  'http.response_time': 'http_response_time_ms',
  'http.active_requests': 'http_active_requests',
  'api.users.fetched': 'api_users_fetched_total',
  'api.products.fetched': 'api_products_fetched_total',
  'api.orders.created': 'api_orders_created_total',
  'api.order_value': 'api_order_value',
  'graphql.operations': 'graphql_operations_total',
  'graphql.operation_time': 'graphql_operation_time_ms',
  'graphql.field_time': 'graphql_field_time_ms',
  'graphql.active_operations': 'graphql_active_operations',
  'app.uptime_seconds': 'app_uptime_seconds',
  'http.request_size': 'http_request_size_bytes',
  'http.response_size': 'http_response_size_bytes',
  'http.errors': 'http_errors_total',
  'graphql.errors': 'graphql_errors_total',
  'messaging.produced': 'messaging_produced_total',
  'messaging.consumed': 'messaging_consumed_total',
  'messaging.processing_time': 'messaging_processing_time_ms',
  'messaging.produce_time': 'messaging_produce_time_ms',
  'pipeline.queue_wait': 'pipeline_queue_wait_ms',
  'pipeline.e2e_time': 'pipeline_e2e_time_ms',
  'db.query_time': 'db_query_time_ms',
  'db.transaction_time': 'db_transaction_time_ms',
  'db.errors': 'db_errors_total',
  'cache.requests': 'cache_requests_total',
  'storage.uploads': 'storage_uploads_total',
  'storage.upload_time': 'storage_upload_time_ms',
  'app.info': 'app_info',
};

const DEFAULT_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];

function toPrometheusName(metric: MetricDefinition): string {
  return PROMETHEUS_NAMES[metric.name] ?? metric.name.replace(/\./g, '_');
}

export class PrometheusProvider implements MetricsProvider {
  readonly name = 'prometheus';

  private readonly registry = new Registry();
  private readonly counters = new Map<string, Counter>();
  private readonly gauges = new Map<string, Gauge>();
  private readonly histograms = new Map<string, Histogram>();

  init(): void {
    const config = loadObservabilityConfig();
    this.registry.setDefaultLabels({
      service: config.service,
      env: config.env,
    });
    collectDefaultMetrics({ register: this.registry });
  }

  increment(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    if (metric.type === 'counter') {
      this.getCounter(metric).inc(metricLabels(metric, labels), value);
      return;
    }

    if (metric.type === 'gauge') {
      this.getGauge(metric).inc(metricLabels(metric, labels), value);
    }
  }

  decrement(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    if (metric.type === 'gauge') {
      this.getGauge(metric).dec(metricLabels(metric, labels), value);
    }
  }

  gauge(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    this.getGauge(metric).set(metricLabels(metric, labels), value);
  }

  histogram(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    this.getHistogram(metric).observe(metricLabels(metric, labels), value);
  }

  getScrapeHandler(): MetricsScrapeHandler {
    return {
      getMetrics: () => this.registry.metrics(),
      getContentType: () => this.registry.contentType,
    };
  }

  private getCounter(metric: MetricDefinition): Counter {
    const name = toPrometheusName(metric);
    let counter = this.counters.get(name);

    if (!counter) {
      counter = new Counter({
        name,
        help: metric.description,
        labelNames: [...metric.labelKeys],
        registers: [this.registry],
      });
      this.counters.set(name, counter);
    }

    return counter;
  }

  private getGauge(metric: MetricDefinition): Gauge {
    const name = toPrometheusName(metric);
    let gauge = this.gauges.get(name);

    if (!gauge) {
      gauge = new Gauge({
        name,
        help: metric.description,
        labelNames: [...metric.labelKeys],
        registers: [this.registry],
      });
      this.gauges.set(name, gauge);
    }

    return gauge;
  }

  private getHistogram(metric: MetricDefinition): Histogram {
    const name = toPrometheusName(metric);
    let histogram = this.histograms.get(name);

    if (!histogram) {
      histogram = new Histogram({
        name,
        help: metric.description,
        labelNames: [...metric.labelKeys],
        buckets: metric.buckets ? [...metric.buckets] : DEFAULT_BUCKETS,
        registers: [this.registry],
      });
      this.histograms.set(name, histogram);
    }

    return histogram;
  }
}

export function createPrometheusProvider(): MetricsProvider {
  return new PrometheusProvider();
}
