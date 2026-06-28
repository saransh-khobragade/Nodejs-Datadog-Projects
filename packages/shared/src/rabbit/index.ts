import amqp from 'amqplib';
import { metrics } from '@app/observability';
import { sharedConfig } from '../config';

type Conn = Awaited<ReturnType<typeof amqp.connect>>;
type Ch = Awaited<ReturnType<Conn['createChannel']>>;

let connection: Conn | null = null;
let channel: Ch | null = null;

async function getChannel(): Promise<Ch> {
  if (!channel) {
    connection = await amqp.connect(sharedConfig.rabbit.url);
    channel = await connection.createChannel();
  }
  return channel;
}

/** Publishes a durable JSON message to a queue, recording messaging.produced{system=rabbitmq}. */
export async function publish(queue: string, message: unknown): Promise<void> {
  const start = Date.now();
  try {
    const ch = await getChannel();
    await ch.assertQueue(queue, { durable: true });
    ch.sendToQueue(queue, Buffer.from(JSON.stringify(message)), {
      persistent: true,
    });
    metrics.histogram('MESSAGING_PRODUCE_TIME', Date.now() - start, {
      system: 'rabbitmq',
      destination: queue,
    });
    metrics.increment('MESSAGING_PRODUCED', 1, {
      system: 'rabbitmq',
      destination: queue,
      status: 'success',
    });
  } catch (err) {
    metrics.increment('MESSAGING_PRODUCED', 1, {
      system: 'rabbitmq',
      destination: queue,
      status: 'error',
    });
    throw err;
  }
}

/** Consumes a queue, acking on success and dead-lettering (nack) on failure. */
export async function consumeQueue(
  queue: string,
  handler: (message: unknown) => Promise<void>
): Promise<void> {
  const ch = await getChannel();
  await ch.assertQueue(queue, { durable: true });
  await ch.prefetch(10);

  await ch.consume(queue, (msg) => {
    if (!msg) return;

    void (async () => {
      const start = Date.now();
      try {
        const parsed = JSON.parse(msg.content.toString()) as unknown;
        await handler(parsed);
        ch.ack(msg);
        metrics.increment('MESSAGING_CONSUMED', 1, {
          system: 'rabbitmq',
          source: queue,
          status: 'success',
        });
      } catch {
        ch.nack(msg, false, false);
        metrics.increment('MESSAGING_CONSUMED', 1, {
          system: 'rabbitmq',
          source: queue,
          status: 'error',
        });
      } finally {
        metrics.histogram('MESSAGING_PROCESSING_TIME', Date.now() - start, {
          system: 'rabbitmq',
          source: queue,
        });
      }
    })();
  });
}

export async function closeRabbit(): Promise<void> {
  if (channel) {
    await channel.close();
    channel = null;
  }
  if (connection) {
    await connection.close();
    connection = null;
  }
}
