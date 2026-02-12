import { createApp } from '../src/app.js';
import { signAccessToken } from '../src/lib/token.js';

/**
 * Create a fresh Hono app instance for testing.
 */
export function createTestApp() {
  return createApp();
}

/**
 * Generate an admin JWT token for testing.
 */
export async function getAdminToken(): Promise<string> {
  return signAccessToken({
    sub: '00000000-0000-0000-0000-000000000001',
    email: 'admin@test.local',
    role: 'project_admin',
  });
}

/**
 * Generate a regular user JWT token for testing.
 */
export async function getUserToken(userId?: string): Promise<string> {
  return signAccessToken({
    sub: userId ?? '00000000-0000-0000-0000-000000000002',
    email: 'user@test.local',
    role: 'user',
  });
}

/**
 * Make a JSON request to the test app.
 */
export function jsonRequest(
  app: ReturnType<typeof createApp>,
  method: string,
  path: string,
  options: {
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  return app.request(path, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
}
