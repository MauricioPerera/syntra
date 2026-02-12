import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { successResponse } from '../../lib/response.js';
import { env } from '../../env.js';
import { logger } from '../../lib/logger.js';
import { DeploymentService } from '../deployments/deployment.service.js';

export const webhooksRoute = new Hono<AppContext>();
const deploymentService = DeploymentService.getInstance();

// ═══════════════════════════════════════════
//  Vercel Deployment Webhook
// ═══════════════════════════════════════════

// POST /api/webhooks/vercel — Vercel deployment webhook (HMAC-SHA1 verified)
webhooksRoute.post('/vercel', async (c) => {
  const secret = env.VERCEL_WEBHOOK_SECRET;
  if (!secret) {
    throw new AppError('Vercel webhook secret not configured', 500, ERROR_CODES.SERVICE_UNAVAILABLE);
  }

  // Read raw body for signature verification
  const rawBody = await c.req.text();
  const signature = c.req.header('x-vercel-signature');

  if (!signature) {
    throw new AppError('Missing x-vercel-signature header', 401, ERROR_CODES.AUTH_INVALID_CREDENTIALS);
  }

  // Verify HMAC-SHA1 signature
  const isValid = await verifyHmacSha1(secret, rawBody, signature);
  if (!isValid) {
    throw new AppError('Invalid webhook signature', 401, ERROR_CODES.AUTH_INVALID_CREDENTIALS);
  }

  // Parse the verified payload
  const payload = JSON.parse(rawBody);
  const { type, payload: eventPayload } = payload;

  logger.info({ type, deploymentId: eventPayload?.deployment?.id }, 'vercel webhook received');

  // Map Vercel event types to deployment status
  if (type === 'deployment.created' || type === 'deployment.ready' || type === 'deployment.error') {
    const deployment = eventPayload?.deployment;
    if (deployment) {
      const statusMap: Record<string, string> = {
        'deployment.created': 'building',
        'deployment.ready': 'ready',
        'deployment.error': 'error',
      };

      try {
        await deploymentService.create({
          status: statusMap[type] ?? 'unknown',
          provider: 'vercel',
          provider_deployment_id: deployment.id ?? undefined,
          url: deployment.url ? `https://${deployment.url}` : undefined,
          meta: {
            name: deployment.name,
            project_id: deployment.projectId,
            target: deployment.target,
            created_at: deployment.createdAt,
          },
          error_message: type === 'deployment.error' ? (deployment.errorMessage ?? 'Deployment failed') : undefined,
        });
      } catch (err) {
        logger.error({ err, type }, 'failed to record vercel deployment');
      }
    }
  }

  return successResponse(c, { received: true });
});

/**
 * Verify HMAC-SHA1 signature from Vercel.
 */
async function verifyHmacSha1(secret: string, payload: string, expectedSignature: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );

  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  const computedSignature = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  // Constant-time comparison
  if (computedSignature.length !== expectedSignature.length) return false;
  let mismatch = 0;
  for (let i = 0; i < computedSignature.length; i++) {
    mismatch |= computedSignature.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
  }
  return mismatch === 0;
}
