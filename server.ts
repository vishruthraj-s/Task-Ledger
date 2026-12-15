import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getDbContext } from './server/db/database.ts';
import { seedDatabase } from './server/db/seed.ts';
import { exceptionHandlingMiddleware } from './server/middleware/exceptionHandling.ts';
import { requestLoggingMiddleware } from './server/middleware/requestLogging.ts';
import { createApiRouter } from './server/routes/apiRouter.ts';

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Initialize database, apply migrations, and seed data
  const dbContext = getDbContext();
  seedDatabase(dbContext.db);

  // Allowed origin helper (never wildcard * on authenticated endpoints)
  const configuredAppUrl = process.env.APP_URL?.trim();
  const allowedOrigin = configuredAppUrl ? new URL(configuredAppUrl).origin : null;

  app.use((req, res, next) => {
    const reqOrigin = req.headers.origin;
    if (reqOrigin && allowedOrigin && reqOrigin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Expose-Headers', 'X-Total-Count, Location, X-Trace-Id');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(requestLoggingMiddleware);
  app.use(express.json({ limit: '1mb' }));

  // Mount backend API routes
  app.use(createApiRouter(dbContext));

  // Global ProblemDetails exception handler for API routes
  app.use(exceptionHandlingMiddleware);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.info(`[TaskLedger] Server listening on http://0.0.0.0:${port} (mode=${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[TaskLedger] Fatal startup failure', err);
  process.exit(1);
});
