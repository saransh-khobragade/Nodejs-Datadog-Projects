import type { MetricsProvider } from '../types';
import { createDatadogProvider } from './datadog.provider';
import { createNoopProvider } from './noop.provider';
import { createPrometheusProvider } from './prometheus.provider';

export type ProviderFactory = () => MetricsProvider;

/** Register new backends here — app code never changes */
export const PROVIDER_REGISTRY: Record<string, ProviderFactory> = {
  prometheus: createPrometheusProvider,
  datadog: createDatadogProvider,
  noop: createNoopProvider,
};

export function resolveProviders(names: string[]): MetricsProvider[] {
  return names.map((name) => {
    const factory = PROVIDER_REGISTRY[name];

    if (!factory) {
      const available = Object.keys(PROVIDER_REGISTRY).join(', ');
      throw new Error(
        `Unknown metrics provider "${name}". Available providers: ${available}`
      );
    }

    return factory();
  });
}
