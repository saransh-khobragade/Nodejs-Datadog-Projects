import { Kafka, logLevel, type Consumer, type Producer } from 'kafkajs';
import { metrics } from '@app/observability';
import { sharedConfig } from '../config';

let kafka: Kafka | null = null;

function getKafka(): Kafka {
  if (!kafka) {
    kafka = new Kafka({
      clientId: sharedConfig.kafka.clientId,
      brokers: sharedConfig.kafka.brokers,
      logLevel: logLevel.NOTHING,
      retry: { retries: 8 },
    });
  }
  return kafka;
}

let producer: Producer | null = null;

export async function getProducer(): Promise<Producer> {
  if (!producer) {
    producer = getKafka().producer();
    await producer.connect();
  }
  return producer;
}

/** Produces a JSON message, recording messaging.produced{system=kafka}. */
export async function produce(
  topic: string,
  key: string,
  message: unknown
): Promise<void> {
  const start = Date.now();
  try {
    const p = await getProducer();
    await p.send({ topic, messages: [{ key, value: JSON.stringify(message) }] });
    metrics.histogram('MESSAGING_PRODUCE_TIME', Date.now() - start, {
      system: 'kafka',
      destination: topic,
    });
    metrics.increment('MESSAGING_PRODUCED', 1, {
      system: 'kafka',
      destination: topic,
      status: 'success',
    });
  } catch (err) {
    metrics.increment('MESSAGING_PRODUCED', 1, {
      system: 'kafka',
      destination: topic,
      status: 'error',
    });
    throw err;
  }
}

/** Subscribes and runs a handler per message, recording consume + processing-time metrics. */
export async function consume(
  groupId: string,
  topic: string,
  handler: (message: unknown) => Promise<void>
): Promise<Consumer> {
  const consumer = getKafka().consumer({ groupId });
  await consumer.connect();
  await consumer.subscribe({ topic, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ message }) => {
      const start = Date.now();
      try {
        const parsed = message.value
          ? (JSON.parse(message.value.toString()) as unknown)
          : null;
        await handler(parsed);
        metrics.increment('MESSAGING_CONSUMED', 1, {
          system: 'kafka',
          source: topic,
          status: 'success',
        });
      } catch (err) {
        metrics.increment('MESSAGING_CONSUMED', 1, {
          system: 'kafka',
          source: topic,
          status: 'error',
        });
        throw err;
      } finally {
        metrics.histogram('MESSAGING_PROCESSING_TIME', Date.now() - start, {
          system: 'kafka',
          source: topic,
        });
      }
    },
  });

  return consumer;
}
