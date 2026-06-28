import { Pool, type QueryResultRow } from 'pg';
import { metrics } from '@app/observability';
import { sharedConfig } from '../config';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ ...sharedConfig.postgres, max: 10 });
  }
  return pool;
}

/** Runs a query while recording db.query_time / db.errors. */
export async function query<T extends QueryResultRow = QueryResultRow>(
  operation: string,
  table: string,
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const start = Date.now();
  try {
    const result = await getPool().query<T>(text, params);
    metrics.histogram('DB_QUERY_TIME', Date.now() - start, {
      operation,
      table,
      status: 'success',
    });
    return result.rows;
  } catch (err) {
    metrics.histogram('DB_QUERY_TIME', Date.now() - start, {
      operation,
      table,
      status: 'error',
    });
    metrics.increment('DB_ERRORS', 1, { operation, table });
    throw err;
  }
}

export interface OrderRow extends QueryResultRow {
  id: string;
  amount: string;
  currency: string;
  status: string;
  pipeline_id: number | null;
  created_at: Date;
  updated_at: Date;
}

export async function initSchema(): Promise<void> {
  await query(
    'create',
    'orders',
    `CREATE TABLE IF NOT EXISTS orders (
       id UUID PRIMARY KEY,
       amount NUMERIC NOT NULL,
       currency TEXT NOT NULL,
       status TEXT NOT NULL,
       pipeline_id INT,
       created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
       updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
     )`
  );
  await query(
    'alter',
    'orders',
    `ALTER TABLE orders ADD COLUMN IF NOT EXISTS pipeline_id INT`
  );
}

/** Inserts an order inside an explicit transaction (the synchronous part of the flow). */
export async function insertOrder(order: {
  id: string;
  amount: number;
  currency: string;
  status: string;
  pipelineId?: number;
}): Promise<void> {
  const client = await getPool().connect();
  const start = Date.now();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO orders (id, amount, currency, status, pipeline_id) VALUES ($1, $2, $3, $4, $5)`,
      [order.id, order.amount, order.currency, order.status, order.pipelineId ?? null]
    );
    await client.query('COMMIT');
    const duration = Date.now() - start;
    metrics.histogram('DB_TRANSACTION_TIME', duration, {
      operation: 'insert',
      table: 'orders',
      status: 'success',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    metrics.histogram('DB_TRANSACTION_TIME', Date.now() - start, {
      operation: 'insert',
      table: 'orders',
      status: 'error',
    });
    metrics.increment('DB_ERRORS', 1, { operation: 'insert', table: 'orders' });
    throw err;
  } finally {
    client.release();
  }
}

export async function updateOrderStatus(
  id: string,
  status: string
): Promise<OrderRow | null> {
  const rows = await query<OrderRow>(
    'update',
    'orders',
    `UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 RETURNING *`,
    [id, status]
  );
  return rows[0] ?? null;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
