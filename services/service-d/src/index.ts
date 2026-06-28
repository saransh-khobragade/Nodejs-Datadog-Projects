import './bootstrap';

import { metrics, startMetricsServer } from '@app/observability';
import {
  consumeQueue,
  updateOrderStatus,
  putJson,
  ensureBucket,
  getPipelines,
  type OrderEvent,
} from '@app/shared';

async function main(): Promise<void> {
  startMetricsServer('service-d');
  await ensureBucket();

  const pipelines = getPipelines();

  for (const pipeline of pipelines) {
    await consumeQueue(pipeline.rabbitQueue, async (message) => {
      const order = message as OrderEvent;
      if (!order?.id) return;

      const waitSince = order.enrichedAt ?? order.createdAt;
      if (waitSince) {
        metrics.histogram('PIPELINE_QUEUE_WAIT', Date.now() - Date.parse(waitSince), {
          system: 'rabbitmq',
          pipeline: String(pipeline.id),
        });
      }

      await updateOrderStatus(order.id, 'processed');

      const processedAt = new Date().toISOString();
      const final: OrderEvent = {
        ...order,
        pipelineId: order.pipelineId ?? pipeline.id,
        status: 'processed',
        processedAt,
      };
      await putJson(`pipeline-${pipeline.id}/orders/${order.id}.json`, final);

      if (order.createdAt) {
        metrics.histogram('PIPELINE_E2E_TIME', Date.parse(processedAt) - Date.parse(order.createdAt), {
          pipeline: String(pipeline.id),
        });
      }
    });

    console.log(
      `[service-d] pipeline ${pipeline.id}: rabbitmq '${pipeline.rabbitQueue}' -> postgres + s3`
    );
  }
}

main().catch((err) => {
  console.error('[service-d] fatal', err);
  process.exit(1);
});
