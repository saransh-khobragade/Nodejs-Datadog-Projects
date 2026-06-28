import { getMetricDefinition, type MetricKey } from './definitions';
import { loadObservabilityConfig } from './config';
import { resolveProviders } from './providers/registry';
import type { MetricLabels, MetricsProvider, MetricsScrapeHandler } from './types';

class MetricsService {
  private providers: MetricsProvider[] = [];
  private initialized = false;

  init(): void {
    if (this.initialized) return;

    const config = loadObservabilityConfig();
    this.providers = resolveProviders(config.providers);

    for (const provider of this.providers) {
      provider.init();
    }

    this.initialized = true;

    // Build/version info as an "info" gauge (always 1; useful dimensions in labels)
    this.gauge('APP_INFO', 1, {
      version: process.env.DD_VERSION ?? '1.0.0',
      runtime: process.version,
    });

    // Uptime gauge, refreshed periodically. Resets to ~0 on restart, so a drop
    // pinpoints which replica recycled. unref() keeps it from blocking exit.
    this.gauge('APP_UPTIME', Math.floor(process.uptime()));
    setInterval(() => {
      this.gauge('APP_UPTIME', Math.floor(process.uptime()));
    }, 10_000).unref();

    console.log(
      `Observability initialized with providers: ${this.providers.map((p) => p.name).join(', ')}`
    );
  }

  increment(key: MetricKey, value = 1, labels?: MetricLabels): void {
    const metric = getMetricDefinition(key);
    for (const provider of this.providers) {
      provider.increment(metric, value, labels);
    }
  }

  decrement(key: MetricKey, value = 1, labels?: MetricLabels): void {
    const metric = getMetricDefinition(key);
    for (const provider of this.providers) {
      provider.decrement(metric, value, labels);
    }
  }

  gauge(key: MetricKey, value: number, labels?: MetricLabels): void {
    const metric = getMetricDefinition(key);
    for (const provider of this.providers) {
      provider.gauge(metric, value, labels);
    }
  }

  histogram(key: MetricKey, value: number, labels?: MetricLabels): void {
    const metric = getMetricDefinition(key);
    for (const provider of this.providers) {
      provider.histogram(metric, value, labels);
    }
  }

  getScrapeHandler(): MetricsScrapeHandler | null {
    for (const provider of this.providers) {
      const handler = provider.getScrapeHandler?.();
      if (handler) return handler;
    }
    return null;
  }
}

export const metrics = new MetricsService();

export function initObservability(): void {
  metrics.init();
}
