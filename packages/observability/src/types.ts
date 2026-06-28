export type MetricType = 'counter' | 'gauge' | 'histogram';

export type MetricLabels = Record<string, string | number>;

export interface MetricDefinition {
  /** Backend-neutral canonical metric name */
  name: string;
  type: MetricType;
  description: string;
  labelKeys: readonly string[];
  /** Optional histogram bucket boundaries (Prometheus only; Datadog aggregates server-side) */
  buckets?: readonly number[];
}

export interface MetricsScrapeHandler {
  getMetrics(): Promise<string>;
  getContentType(): string;
}

/** Contract every metrics backend must implement */
export interface MetricsProvider {
  readonly name: string;
  init(): void | Promise<void>;
  increment(metric: MetricDefinition, value: number, labels?: MetricLabels): void;
  decrement(metric: MetricDefinition, value: number, labels?: MetricLabels): void;
  gauge(metric: MetricDefinition, value: number, labels?: MetricLabels): void;
  histogram(metric: MetricDefinition, value: number, labels?: MetricLabels): void;
  getScrapeHandler?(): MetricsScrapeHandler | null;
}
