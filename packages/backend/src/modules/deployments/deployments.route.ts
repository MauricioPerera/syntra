import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { DeploymentService } from './deployment.service.js';

export const deploymentsRoute = new Hono<AppContext>();
const deploymentService = DeploymentService.getInstance();

// ═══════════════════════════════════════════
//  Deployments
// ═══════════════════════════════════════════

// GET /api/deployments — List deployments (admin, paginated)
deploymentsRoute.get('/', verifyAdmin, async (c) => {
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const status = c.req.query('status');

  const { records, total } = await deploymentService.list({
    limit,
    offset,
    status: status ?? undefined,
  });

  return paginatedResponse(c, records, { limit, offset, total });
});

// POST /api/deployments — Create deployment (admin)
deploymentsRoute.post('/', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { status, provider, provider_deployment_id, url, meta, error_message } = body;

  if (!status || !provider) {
    throw new AppError('status and provider are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const deployment = await deploymentService.create({
    status,
    provider,
    provider_deployment_id,
    url,
    meta,
    error_message,
  });

  return successResponse(c, deployment, 201);
});

// GET /api/deployments/:deploymentId — Get deployment (admin)
deploymentsRoute.get('/:deploymentId', verifyAdmin, async (c) => {
  const deploymentId = c.req.param('deploymentId');
  const deployment = await deploymentService.getById(deploymentId);
  return successResponse(c, deployment);
});

// PATCH /api/deployments/:deploymentId — Update deployment (admin)
deploymentsRoute.patch('/:deploymentId', verifyAdmin, async (c) => {
  const deploymentId = c.req.param('deploymentId');
  const body = await c.req.json();
  const deployment = await deploymentService.updateStatus(deploymentId, body);
  return successResponse(c, deployment);
});

// DELETE /api/deployments/:deploymentId — Delete deployment (admin)
deploymentsRoute.delete('/:deploymentId', verifyAdmin, async (c) => {
  const deploymentId = c.req.param('deploymentId');
  await deploymentService.delete(deploymentId);
  return successResponse(c, { message: 'Deployment deleted' });
});
