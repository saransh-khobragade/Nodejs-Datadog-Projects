import http from 'node:http';
import express from 'express';
import { initSchema } from '@app/shared';
import { configureApp } from './app';
import { createApolloServer } from './graphql';
import { config } from './config';

/** Best-effort schema creation; retries while Postgres warms up. */
async function ensureSchema(retries = 15): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await initSchema();
      console.log('[service-a] orders schema ready');
      return;
    } catch {
      console.warn(`[service-a] schema init not ready (attempt ${attempt}/${retries})`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.error('[service-a] could not initialize orders schema');
}

/** Boots the HTTP server: creates Apollo (wired to the shared server for graceful drain), then listens. */
export async function start(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);

  const apollo = await createApolloServer(httpServer);
  configureApp(app, apollo);

  httpServer.listen(config.port, () => {
    console.log(`Server running on http://localhost:${config.port}`);
    console.log(`Prometheus metrics at http://localhost:${config.port}/metrics`);
    console.log(`GraphQL endpoint at http://localhost:${config.port}/graphql`);
  });

  void ensureSchema();
}
