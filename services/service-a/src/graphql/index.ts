import type { Server } from 'node:http';
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { typeDefs } from './schema';
import { resolvers } from './resolvers';
import { metricsPlugin } from './metrics.plugin';

/** Creates and starts an Apollo Server wired into the shared HTTP server for graceful drain */
export async function createApolloServer(
  httpServer: Server
): Promise<ApolloServer> {
  const server = new ApolloServer({
    typeDefs,
    resolvers,
    plugins: [
      ApolloServerPluginDrainHttpServer({ httpServer }),
      metricsPlugin,
    ],
  });

  await server.start();

  return server;
}
