import type {
  MetricDefinition,
  MetricLabels,
  MetricsProvider,
} from '../types';

/**
 * Template for adding a new metrics backend.
 * 1. Copy this file and implement MetricsProvider
 * 2. Register the factory in providers/registry.ts
 * 3. Enable via METRICS_PROVIDERS=yourprovider
 */
export class ExampleProvider implements MetricsProvider {
  readonly name = 'example';

  init(): void {
    // Connect to your backend here
  }

  increment(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    void metric;
    void value;
    void labels;
  }

  decrement(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    void metric;
    void value;
    void labels;
  }

  gauge(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    void metric;
    void value;
    void labels;
  }

  histogram(metric: MetricDefinition, value: number, labels?: MetricLabels): void {
    void metric;
    void value;
    void labels;
  }
}

export function createExampleProvider(): MetricsProvider {
  return new ExampleProvider();
}
