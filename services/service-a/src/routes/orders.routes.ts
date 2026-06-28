import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { metrics } from '@app/observability';
import {
  insertOrder,
  cacheOrder,
  produce,
  resolvePipeline,
  type OrderEvent,
} from '@app/shared';

const router = Router();

router.post('/api/orders', async (req, res) => {
  const id = randomUUID();
  const rawAmount = Number(req.body?.amount ?? 0);
  const amount = Number.isFinite(rawAmount) ? rawAmount : 0;
  const currency = req.body?.currency ?? 'usd';
  const pipeline = resolvePipeline(req.body?.pipeline);

  const order: OrderEvent = {
    id,
    pipelineId: pipeline.id,
    amount,
    currency,
    status: 'created',
    createdAt: new Date().toISOString(),
  };

  // --- Synchronous part: persist in a transaction, then respond immediately ---
  try {
    await insertOrder({
      id,
      amount,
      currency,
      status: 'created',
      pipelineId: pipeline.id,
    });
  } catch (err) {
    console.error('[service-a] failed to persist order', err);
    res.status(500).json({ error: 'Failed to create order' });
    return;
  }

  metrics.increment('API_ORDERS_CREATED', 1, {
    currency,
    pipeline: String(pipeline.id),
  });
  if (amount > 0) {
    metrics.histogram('API_ORDER_VALUE', amount, { currency, source: 'rest' });
  }

  res.status(201).json({
    id,
    pipelineId: pipeline.id,
    amount,
    currency,
    status: 'created',
  });

  // --- Asynchronous part (after response): cache + produce to this pipeline's Kafka topic ---
  void (async () => {
    try {
      await cacheOrder(id, order);
      await produce(pipeline.kafkaTopic, id, order);
    } catch (err) {
      console.error(
        `[service-a] async publish failed for order ${id} pipeline ${pipeline.id}`,
        err
      );
    }
  })();
});

export default router;
