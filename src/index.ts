import './bootstrap';

import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { expressMiddleware } from '@as-integrations/express4';
import { metricsMiddleware, metricsHandler, metrics } from './observability';
import { createApolloServer } from './graphql';

async function main(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT ?? 3000);
  const httpServer = http.createServer(app);

  app.use(express.json());
  app.use(metricsMiddleware);

  app.get('/metrics', metricsHandler);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/users', (_req, res) => {
    metrics.increment('API_USERS_FETCHED', 1, { source: 'rest' });

    res.json({
      users: [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ],
    });
  });

  app.post('/api/orders', (req, res) => {
    const amount = Number(req.body?.amount ?? 0);
    const currency = req.body?.currency ?? 'usd';

    metrics.increment('API_ORDERS_CREATED', 1, { currency });

    if (Number.isFinite(amount) && amount > 0) {
      metrics.histogram('API_ORDER_VALUE', amount, { currency, source: 'rest' });
    }

    res.status(201).json({ id: crypto.randomUUID(), amount, status: 'created' });
  });

  const apollo = await createApolloServer(httpServer);
  app.use(
    '/graphql',
    cors<cors.CorsRequest>(),
    express.json(),
    expressMiddleware(apollo)
  );

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  httpServer.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    console.log(`Prometheus metrics at http://localhost:${port}/metrics`);
    console.log(`GraphQL endpoint at http://localhost:${port}/graphql`);
  });
}

main().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
