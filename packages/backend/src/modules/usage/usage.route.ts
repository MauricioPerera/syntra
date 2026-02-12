import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { UsageService } from './usage.service.js';

export const usageRoute = new Hono<AppContext>();
const usageService = UsageService.getInstance();

// ═══════════════════════════════════════════
//  MCP Tool Usage
// ═══════════════════════════════════════════

// GET /api/usage — Aggregated usage stats (admin)
usageRoute.get('/', verifyAdmin, async (c) => {
  const stats = await usageService.getUsageStats();
  return successResponse(c, stats);
});

// GET /api/usage/list — Paginated usage records (admin)
usageRoute.get('/list', verifyAdmin, async (c) => {
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const tool_name = c.req.query('tool_name');

  const { records, total } = await usageService.listUsage({
    limit,
    offset,
    tool_name: tool_name ?? undefined,
  });

  return paginatedResponse(c, records, { limit, offset, total });
});

// POST /api/usage — Record tool usage (admin)
usageRoute.post('/', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { tool_name, success } = body;

  if (!tool_name || typeof success !== 'boolean') {
    throw new AppError('tool_name (string) and success (boolean) are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const record = await usageService.recordToolUsage(tool_name, success);
  return successResponse(c, record, 201);
});
