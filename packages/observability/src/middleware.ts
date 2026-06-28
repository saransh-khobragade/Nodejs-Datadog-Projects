import type { Request, Response, NextFunction } from 'express';
import { metrics } from './metrics.service';

export function metricsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const start = Date.now();

  // Captured at entry: Express mutates req.path for mounted sub-apps (e.g. /graphql)
  // by the time the finish handler runs.
  const requestPath = req.originalUrl.split('?')[0];
  const requestSize = Number(req.headers['content-length'] ?? 0);

  metrics.increment('HTTP_ACTIVE_REQUESTS', 1, { method: req.method });

  res.on('finish', () => {
    const duration = Date.now() - start;
    const route = req.route
      ? `${req.baseUrl}${req.route.path}`
      : requestPath;
    const status = String(res.statusCode);
    const labels = { method: req.method, status, route };

    metrics.increment('HTTP_REQUESTS', 1, labels);
    metrics.histogram('HTTP_RESPONSE_TIME', duration, labels);
    metrics.decrement('HTTP_ACTIVE_REQUESTS', 1, { method: req.method });

    metrics.histogram('HTTP_REQUEST_SIZE', requestSize, {
      method: req.method,
      route,
    });
    const responseSize = Number(res.getHeader('content-length') ?? 0);
    metrics.histogram('HTTP_RESPONSE_SIZE', responseSize, {
      method: req.method,
      route,
      status,
    });

    if (res.statusCode >= 400) {
      metrics.increment('HTTP_ERRORS', 1, {
        method: req.method,
        route,
        status,
        type: res.statusCode >= 500 ? 'server_error' : 'client_error',
      });
    }
  });

  next();
}

export async function metricsHandler(
  _req: Request,
  res: Response
): Promise<void> {
  const handler = metrics.getScrapeHandler();

  if (!handler) {
    res.status(404).json({ error: 'No metrics scrape provider configured' });
    return;
  }

  res.set('Content-Type', handler.getContentType());
  res.end(await handler.getMetrics());
}
