import type { ApolloServerPlugin } from '@apollo/server';
import { metrics } from '@app/observability';

/** Error codes Apollo assigns before execution (bad query from the client) */
const PRE_EXECUTION_ERROR_CODES = new Set([
  'GRAPHQL_PARSE_FAILED',
  'GRAPHQL_VALIDATION_FAILED',
  'BAD_USER_INPUT',
  'PERSISTED_QUERY_NOT_FOUND',
]);

/** Records per-operation and per-field GraphQL metrics through the observability layer */
export const metricsPlugin: ApolloServerPlugin = {
  async requestDidStart() {
    const start = Date.now();
    let errored = false;
    let phase = 'execution';

    metrics.increment('GRAPHQL_ACTIVE_OPERATIONS', 1);

    return {
      async didEncounterErrors(ctx) {
        errored = true;

        // A parse/validation error means the request never reached resolvers.
        const isPreExecution = ctx.errors.some((err) => {
          const code = err.extensions?.code;
          return typeof code === 'string' && PRE_EXECUTION_ERROR_CODES.has(code);
        });
        phase = isPreExecution ? 'validation' : 'execution';
      },

      async executionDidStart() {
        return {
          willResolveField({ info }) {
            const fieldStart = process.hrtime.bigint();
            return () => {
              const durationMs = Number(process.hrtime.bigint() - fieldStart) / 1e6;
              metrics.histogram('GRAPHQL_FIELD_TIME', durationMs, {
                parentType: info.parentType.name,
                field: info.fieldName,
              });
            };
          },
        };
      },

      async willSendResponse(ctx) {
        const type = ctx.operation?.operation ?? 'unknown';
        const operation =
          ctx.operationName ?? ctx.operation?.name?.value ?? 'anonymous';
        const status = errored ? 'error' : 'success';
        const duration = Date.now() - start;

        metrics.increment('GRAPHQL_OPERATIONS', 1, { operation, type, status });
        metrics.histogram('GRAPHQL_OPERATION_TIME', duration, { operation, type });
        metrics.decrement('GRAPHQL_ACTIVE_OPERATIONS', 1);

        if (errored) {
          metrics.increment('GRAPHQL_ERRORS', 1, { operation, type, phase });
        }
      },
    };
  },
};
