import http from 'node:http';
import { metrics } from './metrics.service';

/**
 * Minimal HTTP server exposing /health and /metrics for non-Express services
 * (e.g. the Kafka/RabbitMQ consumer services), so Prometheus can scrape them.
 */
export function startMetricsServer(
  serviceName: string,
  port = Number(process.env.METRICS_PORT ?? 9100)
): http.Server {
  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          service: serviceName,
          timestamp: new Date().toISOString(),
        })
      );
      return;
    }

    if (req.url === '/metrics') {
      const handler = metrics.getScrapeHandler();
      if (!handler) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'No metrics scrape provider configured' }));
        return;
      }
      void handler.getMetrics().then((body) => {
        res.writeHead(200, { 'Content-Type': handler.getContentType() });
        res.end(body);
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  server.listen(port, () => {
    console.log(`[${serviceName}] metrics/health on :${port}`);
  });

  return server;
}
