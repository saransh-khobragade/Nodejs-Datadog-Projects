import './bootstrap';

import { metrics, startMetricsServer } from '@app/observability';
import {
  consume,
  publish,
  cacheOrder,
  getPipelines,
  type OrderEvent,
} from '@app/shared';

function tierFor(amount: number): string {
  if (amount > 500) return 'gold';
  if (amount > 100) return 'silver';
  return 'bronze';
}

async function main(): Promise<void> {
  startMetricsServer('service-c');

  const pipelines = getPipelines();

  for (const pipeline of pipelines) {
    await consume(pipeline.kafkaGroup, pipeline.kafkaTopic, async (message) => {
      const order = message as OrderEvent;
      if (!order?.id) return;

      if (order.createdAt) {
        metrics.histogram('PIPELINE_QUEUE_WAIT', Date.now() - Date.parse(order.createdAt), {
          system: 'kafka',
          pipeline: String(pipeline.id),
        });
      }

      const enriched: OrderEvent = {
        ...order,
        pipelineId: order.pipelineId ?? pipeline.id,
        status: 'enriched',
        enrichedAt: new Date().toISOString(),
        customerTier: tierFor(order.amount),
      };

      await cacheOrder(order.id, enriched);
      await publish(pipeline.rabbitQueue, enriched);
    });

    console.log(
      `[service-c] pipeline ${pipeline.id}: kafka '${pipeline.kafkaTopic}' -> rabbitmq '${pipeline.rabbitQueue}'`
    );
  }
}

main().catch((err) => {
  console.error('[service-c] fatal', err);
  process.exit(1);
});
