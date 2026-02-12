import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { env } from './env.js';
import { errorHandler } from './middleware/error.js';
import { healthRoute } from './modules/health/health.route.js';
import { authRoute } from './modules/auth/auth.route.js';
import { databaseRoute } from './modules/database/database.route.js';
import { storageRoute } from './modules/storage/storage.route.js';
import { realtimeRoute } from './modules/realtime/realtime.route.js';
import { aiRoute } from './modules/ai/ai.route.js';
import { deploymentsRoute } from './modules/deployments/deployments.route.js';
import { secretsRoute } from './modules/secrets/secrets.route.js';
import { metadataRoute } from './modules/metadata/metadata.route.js';
import { usageRoute } from './modules/usage/usage.route.js';
import { docsRoute } from './modules/docs/docs.route.js';
import { webhooksRoute } from './modules/webhooks/webhooks.route.js';
import { functionsRoute } from './modules/functions/functions.route.js';
import { logsRoute } from './modules/logs/logs.route.js';
import { schedulesRoute } from './modules/schedules/schedules.route.js';
import { emailRoute } from './modules/email/email.route.js';
import { mcpRoute } from './mcp/route.js';
import { logger } from './lib/logger.js';

export type AppVariables = {
  user: { id: string; email: string; role: string };
  validatedBody: unknown;
  validatedQuery: unknown;
  validatedParams: unknown;
  apiKey: string;
  authenticated: boolean;
};

export type AppContext = {
  Variables: AppVariables;
};

export function createApp() {
  const app = new Hono<AppContext>();

  // ── Global middleware ──

  // CORS (restricted to configured origins)
  const origins = env.CORS_ORIGINS.split(',').map((o) => o.trim());
  app.use(
    '*',
    cors({
      origin: origins,
      credentials: true,
      allowHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-API-Key'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 86400,
    }),
  );

  // Request logging
  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    const ms = Date.now() - start;
    if (!c.req.path.includes('/health')) {
      logger.info({ method: c.req.method, path: c.req.path, status: c.res.status, ms }, 'request');
    }
  });

  // ── Routes ──
  const api = app.basePath('/api');

  api.route('/health', healthRoute);

  api.route('/auth', authRoute);

  api.route('/database', databaseRoute);

  api.route('/storage', storageRoute);

  api.route('/realtime', realtimeRoute);

  api.route('/ai', aiRoute);

  api.route('/deployments', deploymentsRoute);

  api.route('/secrets', secretsRoute);

  api.route('/metadata', metadataRoute);

  api.route('/usage', usageRoute);

  api.route('/docs', docsRoute);

  api.route('/webhooks', webhooksRoute);

  api.route('/functions', functionsRoute);

  api.route('/logs', logsRoute);

  api.route('/schedules', schedulesRoute);

  api.route('/email', emailRoute);

  api.route('/mcp', mcpRoute);

  // ── Error handler ──
  app.onError(errorHandler);

  // ── 404 handler ──
  app.notFound((c) =>
    c.json(
      {
        error: 'NOT_FOUND',
        message: `Endpoint ${c.req.method} ${c.req.path} not found`,
        statusCode: 404,
        nextActions: 'Check the API documentation for available endpoints',
      },
      404,
    ),
  );

  return app;
}
