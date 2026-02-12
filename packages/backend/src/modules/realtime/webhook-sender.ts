import { logger } from '../../lib/logger.js';

const MAX_RETRIES = 2;
const BACKOFF_BASE_MS = 1000;

interface WebhookPayload {
  channel: string;
  event: string;
  payload: unknown;
  sender_id: string | null;
  timestamp: string;
}

/**
 * Send a webhook to a URL with retry and exponential backoff.
 */
async function sendWithRetry(url: string, body: WebhookPayload, attempt: number = 0): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000), // 10s timeout
    });

    if (response.ok) return true;

    if (attempt < MAX_RETRIES && response.status >= 500) {
      const delay = BACKOFF_BASE_MS * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
      return sendWithRetry(url, body, attempt + 1);
    }

    logger.warn({ url, status: response.status, attempt }, 'webhook:failed');
    return false;
  } catch (err) {
    if (attempt < MAX_RETRIES) {
      const delay = BACKOFF_BASE_MS * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
      return sendWithRetry(url, body, attempt + 1);
    }
    logger.warn({ url, err, attempt }, 'webhook:error');
    return false;
  }
}

/**
 * Deliver webhooks to multiple URLs in parallel.
 */
export async function deliverWebhooks(
  urls: string[],
  payload: WebhookPayload,
): Promise<{ delivered: number; failed: number }> {
  const results = await Promise.all(
    urls.map((url) => sendWithRetry(url, payload)),
  );

  const delivered = results.filter(Boolean).length;
  return { delivered, failed: results.length - delivered };
}
