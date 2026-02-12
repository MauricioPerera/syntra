import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { LogService } from './log.service.js';

export const logsRoute = new Hono<AppContext>();
const logService = LogService.getInstance();

// GET /api/logs/audit — List audit logs (paginated, filterable)
logsRoute.get('/audit', verifyAdmin, async (c) => {
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const module = c.req.query('module');
  const action = c.req.query('action');
  const actor = c.req.query('actor');

  const { logs, total } = await logService.listAuditLogs({
    limit,
    offset,
    module: module ?? undefined,
    action: action ?? undefined,
    actor: actor ?? undefined,
  });

  return paginatedResponse(c, logs, { limit, offset, total });
});

// GET /api/logs/audit/stats — Aggregate counts by module
logsRoute.get('/audit/stats', verifyAdmin, async (c) => {
  const stats = await logService.getLogStats();
  return successResponse(c, stats);
});

// POST /api/logs/audit — Create an audit log entry
logsRoute.post('/audit', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { actor, action, module, details, ip_address } = body;

  if (!actor || !action || !module) {
    throw new AppError('actor, action, and module are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const log = await logService.createAuditLog({ actor, action, module, details, ip_address });
  return successResponse(c, log, 201);
});
