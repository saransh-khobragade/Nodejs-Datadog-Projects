// Must be first: initialize tracing/metrics before broker/db/storage clients are loaded.
import 'dotenv/config';
import { initObservability } from '@app/observability';

initObservability();
