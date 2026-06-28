import { hostname } from 'node:os';
import type { MetricDefinition, MetricLabels } from './types';

/**
 * Identifies the replica emitting a metric. In cluster mode every container
 * shares one dogstatsd agent, so without this tag per-replica gauges (e.g.
 * active requests) would collide/overwrite at the agent. Prometheus gets an
 * equivalent `instance` label for free from the scrape target.
 */
const INSTANCE = process.env.HOSTNAME ?? hostname();

export interface ObservabilityConfig {
  service: string;
  env: string;
  providers: string[];
}

export function loadObservabilityConfig(): ObservabilityConfig {
  const providers = (process.env.METRICS_PROVIDERS ?? 'prometheus')
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);

  return {
    service: process.env.METRICS_SERVICE ?? process.env.DD_SERVICE ?? 'express-api',
    env: process.env.METRICS_ENV ?? process.env.DD_ENV ?? 'development',
    providers,
  };
}

export function providerTags(labels?: MetricLabels): Record<string, string> {
  const config = loadObservabilityConfig();
  const tags: Record<string, string> = {
    service: config.service,
    env: config.env,
    instance: INSTANCE,
  };

  if (!labels) {
    return tags;
  }

  for (const [key, value] of Object.entries(labels)) {
    tags[key] = String(value);
  }

  return tags;
}

export function metricLabels(
  definition: MetricDefinition,
  labels?: MetricLabels
): Record<string, string> {
  const normalized: Record<string, string> = {};

  for (const key of definition.labelKeys) {
    if (labels?.[key] !== undefined) {
      normalized[key] = String(labels[key]);
    }
  }

  return normalized;
}
