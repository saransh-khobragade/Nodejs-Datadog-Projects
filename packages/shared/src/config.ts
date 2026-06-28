/** Connection settings for all shared infrastructure clients (env-driven). */
export const sharedConfig = {
  postgres: {
    host: process.env.PG_HOST ?? 'localhost',
    port: Number(process.env.PG_PORT ?? 5432),
    user: process.env.PG_USER ?? 'app',
    password: process.env.PG_PASSWORD ?? 'app',
    database: process.env.PG_DATABASE ?? 'app',
  },
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6379),
  },
  kafka: {
    brokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
    // Append HOSTNAME so each replica gets a unique Kafka client id in cluster mode.
    clientId: [process.env.KAFKA_CLIENT_ID ?? 'app', process.env.HOSTNAME]
      .filter(Boolean)
      .join('-'),
  },
  rabbit: {
    url: process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672',
  },
  s3: {
    endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
    region: process.env.S3_REGION ?? 'us-east-1',
    accessKeyId: process.env.S3_ACCESS_KEY ?? 'minioadmin',
    secretAccessKey: process.env.S3_SECRET_KEY ?? 'minioadmin',
    bucket: process.env.S3_BUCKET ?? 'orders',
    forcePathStyle: true,
  },
};
