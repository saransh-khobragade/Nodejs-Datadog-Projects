import express from 'express';
import cors from 'cors';
import { expressMiddleware } from '@as-integrations/express4';
import type { ApolloServer } from '@apollo/server';
import { metricsMiddleware, metricsHandler } from '@app/observability';
import routes from './routes';

/** Wires middleware, REST routes, GraphQL, and the metrics endpoint onto an Express app. */
export function configureApp(app: express.Express, apollo: ApolloServer): void {
  app.use(express.json());
  app.use(metricsMiddleware);

  app.get('/metrics', metricsHandler);

  app.use(routes);

  app.use(
    '/graphql',
    cors<cors.CorsRequest>(),
    express.json(),
    expressMiddleware(apollo)
  );

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
}
