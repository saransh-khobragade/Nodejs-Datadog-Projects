// Must be first: initializes tracing/metrics before any other module is loaded.
import './bootstrap';

import { start } from './server';

start().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
