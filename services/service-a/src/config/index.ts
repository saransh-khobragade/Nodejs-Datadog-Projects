/** Application-level runtime configuration (observability config lives in src/observability/config.ts). */
export const config = {
  port: Number(process.env.PORT ?? 3000),
};
