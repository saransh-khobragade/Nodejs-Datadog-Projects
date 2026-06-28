// Must be first: initialize tracing/metrics before broker clients are loaded.
import 'dotenv/config';
import { initObservability } from '@app/observability';

initObservability();
