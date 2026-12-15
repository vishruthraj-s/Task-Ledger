import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      traceId?: string;
    }
  }
}

export function requestLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const traceId = crypto.randomUUID().slice(0, 12);
  req.traceId = traceId;
  res.setHeader('X-Trace-Id', traceId);

  const startedAt = performance.now();
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

  res.on('finish', () => {
    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
    if (req.path.startsWith('/api') || req.path === '/db-check' || req.path.startsWith('/review')) {
      console.info(
        `[HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms) ip=${clientIp} traceId=${traceId}`,
      );
    }
  });

  next();
}
