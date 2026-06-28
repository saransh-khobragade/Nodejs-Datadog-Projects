import { loadObservabilityConfig, providerTags } from '../config';
import type {
  MetricDefinition,
  MetricLabels,
  MetricsProvider,
} from '../types';

type DogStatsD = {
  increment: (
    stat: string,
    value?: number,
    tags?: Record<string, string | number> | string[]
  ) => void;
  decrement: (
    stat: string,
    value?: number,
    tags?: Record<string, string | number> | string[]
  ) => void;
  gauge: (
    stat: string,
    value: number,
    tags?: Record<string, string | number> | string[]
  ) => void;
  histogram: (
    stat: string,
    value: number,
    tags?: Record<string, string | number> | string[]
  ) => void;
};

export class DatadogProvider implements MetricsProvider {
  readonly name = 'datadog';

  private client: DogStatsD | null = null;

  /** In-memory gauge state per metric+label-set, so gauges stay true gauges in Datadog */
  private readonly gaugeValues = new Map<string, number>();

  init(): void {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const tracer = require('dd-trace');

    const config = loadObservabilityConfig();

    tracer.init({
      service: config.service,
      env: config.env,
      version: process.env.DD_VERSION ?? '1.0.0',
      hostname: process.env.DD_AGENT_HOST ?? '127.0.0.1',
      port: Number(process.env.DD_TRACE_AGENT_PORT ?? 8126),
      logInjection: true,
      runtimeMetrics: true,
      dogstatsd: {
        hostname: process.env.DD_AGENT_HOST ?? '127.0.0.1',
        port: Number(process.env.DD_DOGSTATSD_PORT ?? 8125),
      },
    });

    this.client = tracer.dogstatsd as DogStatsD;
  }

  increment(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    if (metric.type === 'gauge') {
      this.adjustGauge(metric, value, labels);
      return;
    }

    this.client?.increment(metric.name, value, providerTags(labels));
  }

  decrement(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    if (metric.type === 'gauge') {
      this.adjustGauge(metric, -value, labels);
      return;
    }

    this.client?.decrement(metric.name, value, providerTags(labels));
  }

  gauge(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    const tags = providerTags(labels);
    this.gaugeValues.set(this.gaugeKey(metric, tags), value);
    this.client?.gauge(metric.name, value, tags);
  }

  histogram(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    this.client?.histogram(metric.name, value, providerTags(labels));
  }

  /** Track a relative change against the last known gauge value and emit the absolute */
  private adjustGauge(
    metric: MetricDefinition,
    delta: number,
    labels?: MetricLabels
  ): void {
    const tags = providerTags(labels);
    const key = this.gaugeKey(metric, tags);
    const next = (this.gaugeValues.get(key) ?? 0) + delta;

    this.gaugeValues.set(key, next);
    this.client?.gauge(metric.name, next, tags);
  }

  private gaugeKey(
    metric: MetricDefinition,
    tags: Record<string, string>
  ): string {
    const serialized = Object.keys(tags)
      .sort()
      .map((k) => `${k}:${tags[k]}`)
      .join(',');

    return `${metric.name}|${serialized}`;
  }
}

export function createDatadogProvider(): MetricsProvider {
  return new DatadogProvider();
}
