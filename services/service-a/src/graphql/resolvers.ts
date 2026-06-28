import { randomUUID } from 'node:crypto';
import { metrics } from '@app/observability';
import { users, products, orders } from '@app/shared';

interface CreateOrderInput {
  amount: number;
  currency?: string;
}

export const resolvers = {
  Query: {
    users: () => {
      metrics.increment('API_USERS_FETCHED', 1, { source: 'graphql' });
      return users;
    },

    user: (_parent: unknown, args: { id: string }) => {
      metrics.increment('API_USERS_FETCHED', 1, { source: 'graphql' });
      return users.find((u) => u.id === args.id) ?? null;
    },

    products: () => {
      metrics.increment('API_PRODUCTS_FETCHED', 1, { source: 'graphql' });
      return products;
    },

    product: (_parent: unknown, args: { id: string }) => {
      metrics.increment('API_PRODUCTS_FETCHED', 1, { source: 'graphql' });
      return products.find((p) => p.id === args.id) ?? null;
    },

    orders: () => orders,
  },

  Mutation: {
    createOrder: (_parent: unknown, args: { input: CreateOrderInput }) => {
      const currency = args.input.currency ?? 'usd';
      const amount = args.input.amount;

      metrics.increment('API_ORDERS_CREATED', 1, { currency });

      if (Number.isFinite(amount) && amount > 0) {
        metrics.histogram('API_ORDER_VALUE', amount, { currency, source: 'graphql' });
      }

      return {
        id: randomUUID(),
        amount: args.input.amount,
        currency,
        status: 'created',
      };
    },
  },
};
