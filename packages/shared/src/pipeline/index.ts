/** Shared contracts for the order pipeline (service-a -> Kafka -> service-c -> RabbitMQ -> service-d -> S3). */

/** Number of independent pipelines (each gets its own Kafka topic + RabbitMQ queue). */
export const PIPELINE_COUNT = Math.max(1, Number(process.env.PIPELINE_COUNT ?? 3));

export interface PipelineDef {
  id: number;
  kafkaTopic: string;
  rabbitQueue: string;
  kafkaGroup: string;
}

/** Returns all configured pipelines: orders.created.{id} -> orders.enriched.{id}. */
export function getPipelines(): PipelineDef[] {
  return Array.from({ length: PIPELINE_COUNT }, (_, id) => ({
    id,
    kafkaTopic: `orders.created.${id}`,
    rabbitQueue: `orders.enriched.${id}`,
    kafkaGroup: `enrichment-${id}`,
  }));
}

export function getPipeline(id: number): PipelineDef {
  const pipeline = getPipelines().find((p) => p.id === id);
  if (!pipeline) {
    throw new Error(`Unknown pipeline id ${id} (PIPELINE_COUNT=${PIPELINE_COUNT})`);
  }
  return pipeline;
}

let roundRobinCounter = 0;

/** Picks the next pipeline when the client does not specify one. */
export function pickPipelineRoundRobin(): PipelineDef {
  const pipelines = getPipelines();
  const pipeline = pipelines[roundRobinCounter % pipelines.length];
  roundRobinCounter++;
  return pipeline;
}

/** Resolves an explicit pipeline id from the request, or round-robins. */
export function resolvePipeline(input?: unknown): PipelineDef {
  if (input !== undefined && input !== null && input !== '') {
    const id = Number(input);
    if (Number.isInteger(id) && id >= 0 && id < PIPELINE_COUNT) {
      return getPipeline(id);
    }
  }
  return pickPipelineRoundRobin();
}

export type OrderStatus = 'created' | 'enriched' | 'processed';

export interface OrderEvent {
  id: string;
  pipelineId: number;
  amount: number;
  currency: string;
  status: OrderStatus;
  createdAt: string;
  /** Added by service-c during enrichment */
  enrichedAt?: string;
  customerTier?: string;
  /** Added by service-d when persisted/dumped */
  processedAt?: string;
}
