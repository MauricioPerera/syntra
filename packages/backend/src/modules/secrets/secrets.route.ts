import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { SecretService } from './secret.service.js';

export const secretsRoute = new Hono<AppContext>();
const secretService = SecretService.getInstance();

// ═══════════════════════════════════════════
//  Secrets Management
// ═══════════════════════════════════════════

// GET /api/secrets — List secrets metadata (admin)
secretsRoute.get('/', verifyAdmin, async (c) => {
  const secrets = await secretService.listSecrets();
  return successResponse(c, secrets);
});

// POST /api/secrets — Create a secret (admin)
secretsRoute.post('/', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { key, value, is_reserved, expires_at } = body;

  if (!key || !value) {
    throw new AppError('key and value are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await secretService.createSecret(key, value, {
    isReserved: is_reserved,
    expiresAt: expires_at ? new Date(expires_at) : undefined,
  });

  return successResponse(c, result, 201);
});

// GET /api/secrets/:secretId — Get secret metadata (admin)
// Note: Does NOT return the decrypted value for security reasons.
secretsRoute.get('/:secretId', verifyAdmin, async (c) => {
  const secretId = c.req.param('secretId');

  // Use listSecrets and filter to avoid returning decrypted value
  const secrets = await secretService.listSecrets();
  const secret = secrets.find((s) => s.id === secretId);

  if (!secret) {
    throw new AppError('Secret not found', 404, ERROR_CODES.SECRET_NOT_FOUND);
  }

  return successResponse(c, secret);
});

// DELETE /api/secrets/:secretId — Delete a secret (admin)
secretsRoute.delete('/:secretId', verifyAdmin, async (c) => {
  const secretId = c.req.param('secretId');
  await secretService.deleteSecret(secretId);
  return successResponse(c, { message: 'Secret deleted' });
});

// POST /api/secrets/rotate-api-key — Rotate API key (admin)
secretsRoute.post('/rotate-api-key', verifyAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const gracePeriodMs = body.grace_period_ms ?? 0;

  if (typeof gracePeriodMs !== 'number' || gracePeriodMs < 0) {
    throw new AppError('grace_period_ms must be a non-negative number', 400, ERROR_CODES.INVALID_INPUT);
  }

  const newApiKey = await secretService.rotateApiKey(gracePeriodMs);

  return successResponse(c, {
    api_key: newApiKey,
    grace_period_ms: gracePeriodMs,
    message: gracePeriodMs > 0
      ? `New API key generated. Old key will remain valid for ${gracePeriodMs}ms.`
      : 'New API key generated. Old key has been deactivated immediately.',
  });
});
