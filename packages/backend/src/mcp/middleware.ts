import { SecretService } from '../modules/secrets/secret.service.js';
import { UsageService } from '../modules/usage/usage.service.js';
import { AppError } from '../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

/**
 * Extract and verify API key from a Web Standard Request.
 * Returns the validated API key string.
 */
export async function extractAndVerifyApiKey(req: Request): Promise<string> {
  let apiKey: string | null = null;

  // Check X-API-Key header
  apiKey = req.headers.get('x-api-key');

  // Fallback: check Bearer token with ik_ prefix
  if (!apiKey) {
    const auth = req.headers.get('authorization');
    if (auth?.startsWith('Bearer ik_')) {
      apiKey = auth.slice(7);
    }
  }

  if (!apiKey) {
    throw new AppError('API key required', 401, ERROR_CODES.AUTH_INVALID_API_KEY);
  }

  const isValid = await SecretService.getInstance().verifyApiKey(apiKey);
  if (!isValid) {
    throw new AppError('Invalid API key', 401, ERROR_CODES.AUTH_INVALID_API_KEY);
  }

  return apiKey;
}

/**
 * Wrap a tool handler with usage tracking.
 * Records success/failure in system.mcp_usage.
 */
export async function withUsageTracking(
  toolName: string,
  handler: () => Promise<CallToolResult>,
): Promise<CallToolResult> {
  try {
    const result = await handler();
    UsageService.getInstance().recordToolUsage(toolName, true).catch(() => {});
    return result;
  } catch (err: any) {
    UsageService.getInstance().recordToolUsage(toolName, false).catch(() => {});

    const code = err?.code ?? 'INTERNAL_ERROR';
    const message = err?.message ?? 'Unknown error';

    return {
      content: [{ type: 'text', text: JSON.stringify({ error: true, code, message }) }],
      isError: true,
    };
  }
}

/**
 * Helper to create a successful tool result with JSON content.
 */
export function toolResult(data: unknown): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}
