import type { MetricsProvider } from '../types';

/** Safe no-op provider for tests or disabled environments */
export class NoopProvider implements MetricsProvider {
  readonly name = 'noop';

  init(): void {}

  increment(): void {}
  decrement(): void {}
  gauge(): void {}
  histogram(): void {}
}

export function createNoopProvider(): MetricsProvider {
  return new NoopProvider();
}
