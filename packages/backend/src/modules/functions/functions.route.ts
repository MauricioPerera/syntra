import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyUser, verifyAdmin } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { FunctionService } from './function.service.js';

export const functionsRoute = new Hono<AppContext>();
const functionService = FunctionService.getInstance();

// ═══════════════════════════════════════════
//  Function Definitions (Admin)
// ═══════════════════════════════════════════

// GET /api/functions — List functions
functionsRoute.get('/', verifyAdmin, async (c) => {
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const status = c.req.query('status');

  const { functions, total } = await functionService.listFunctions({
    limit,
    offset,
    status: status ?? undefined,
  });

  return paginatedResponse(c, functions, { limit, offset, total });
});

// POST /api/functions — Create function
functionsRoute.post('/', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { name, slug, code, description } = body;

  if (!name || !slug || !code) {
    throw new AppError('name, slug, and code are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const fn = await functionService.createFunction({ name, slug, code, description });
  return successResponse(c, fn, 201);
});

// GET /api/functions/:functionId — Get function
functionsRoute.get('/:functionId', verifyAdmin, async (c) => {
  const functionId = c.req.param('functionId');
  const fn = await functionService.getFunction(functionId);
  return successResponse(c, fn);
});

// PATCH /api/functions/:functionId — Update function
functionsRoute.patch('/:functionId', verifyAdmin, async (c) => {
  const functionId = c.req.param('functionId');
  const body = await c.req.json();
  const fn = await functionService.updateFunction(functionId, body);
  return successResponse(c, fn);
});

// DELETE /api/functions/:functionId — Delete function
functionsRoute.delete('/:functionId', verifyAdmin, async (c) => {
  const functionId = c.req.param('functionId');
  await functionService.deleteFunction(functionId);
  return successResponse(c, { message: 'Function deleted' });
});

// ═══════════════════════════════════════════
//  Deployment (Admin)
// ═══════════════════════════════════════════

// POST /api/functions/:functionId/deploy — Deploy function
functionsRoute.post('/:functionId/deploy', verifyAdmin, async (c) => {
  const functionId = c.req.param('functionId');
  const deployment = await functionService.deployFunction(functionId);
  return successResponse(c, deployment, 201);
});

// GET /api/functions/:functionId/deployments — List deployments
functionsRoute.get('/:functionId/deployments', verifyAdmin, async (c) => {
  const functionId = c.req.param('functionId');
  const deployments = await functionService.listDeployments(functionId);
  return successResponse(c, deployments);
});

// ═══════════════════════════════════════════
//  Invoke (User)
// ═══════════════════════════════════════════

// POST /api/functions/:slug/invoke — Invoke function (proxy to Deno runtime)
functionsRoute.post('/:slug/invoke', verifyUser, async (c) => {
  const slug = c.req.param('slug');
  const body = await c.req.json().catch(() => ({}));

  const result = await functionService.invokeFunction(slug, body);

  return c.json(result.body, result.status as any);
});
