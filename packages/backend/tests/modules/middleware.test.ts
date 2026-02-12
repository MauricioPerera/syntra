import { describe, it, expect, vi, beforeAll } from 'vitest';

// Mock the DB client — must be declared before any app imports
vi.mock('../../src/db/client.js', () => {
  const mockExecute = vi.fn().mockResolvedValue([]);
  const mockExecuteTakeFirst = vi.fn().mockResolvedValue(null);
  const mockOrderBy = vi.fn().mockReturnValue({ execute: mockExecute });
  const mockWhere = vi.fn().mockReturnValue({
    executeTakeFirst: mockExecuteTakeFirst,
    execute: mockExecute,
  });
  const mockSelectAll = vi.fn().mockReturnValue({
    orderBy: mockOrderBy,
    where: mockWhere,
    execute: mockExecute,
  });
  const mockSelectFrom = vi.fn().mockReturnValue({
    selectAll: mockSelectAll,
  });

  return {
    db: {
      selectFrom: mockSelectFrom,
    },
    pool: {
      connect: vi.fn().mockResolvedValue({
        query: vi.fn().mockResolvedValue({ rows: [] }),
        release: vi.fn(),
      }),
    },
    createDedicatedClient: vi.fn(),
    closeDb: vi.fn(),
  };
});

import { createTestApp, getAdminToken, getUserToken, jsonRequest } from '../helpers.js';

describe('Middleware', () => {
  const app = createTestApp();
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    adminToken = await getAdminToken();
    userToken = await getUserToken();
  });

  // ─── 404 Handler ─────────────────────────────────────────

  describe('404 Not Found Handler', () => {
    it('returns 404 with proper error format for unknown routes', async () => {
      const res = await app.request('/api/nonexistent-route');
      expect(res.status).toBe(404);

      const body = await res.json();
      expect(body.error).toBe('NOT_FOUND');
      expect(body.statusCode).toBe(404);
      expect(body.message).toContain('/api/nonexistent-route');
      expect(body.nextActions).toBeDefined();
    });

    it('includes HTTP method in the 404 message', async () => {
      const res = await app.request('/api/does-not-exist', { method: 'POST' });
      expect(res.status).toBe(404);

      const body = await res.json();
      expect(body.message).toContain('POST');
      expect(body.message).toContain('/api/does-not-exist');
    });

    it('returns 404 for completely unmatched paths outside /api', async () => {
      const res = await app.request('/something/random');
      expect(res.status).toBe(404);

      const body = await res.json();
      expect(body.error).toBe('NOT_FOUND');
    });
  });

  // ─── CORS ────────────────────────────────────────────────

  describe('CORS Headers', () => {
    it('includes CORS headers for allowed origin', async () => {
      const res = await app.request('/api/health', {
        headers: {
          Origin: 'http://localhost:3000',
        },
      });

      expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
    });

    it('handles OPTIONS preflight requests', async () => {
      const res = await app.request('/api/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:3000',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type, Authorization',
        },
      });

      // Preflight should succeed (Hono CORS returns 204 for OPTIONS)
      expect(res.status === 200 || res.status === 204).toBe(true);
      expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
      expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    });

    it('allows the Authorization header in CORS', async () => {
      const res = await app.request('/api/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:3000',
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'Authorization',
        },
      });

      const allowedHeaders = res.headers.get('access-control-allow-headers') ?? '';
      expect(allowedHeaders.toLowerCase()).toContain('authorization');
    });

    it('does not include CORS header for disallowed origin', async () => {
      const res = await app.request('/api/health', {
        headers: {
          Origin: 'http://evil-site.com',
        },
      });

      const origin = res.headers.get('access-control-allow-origin');
      // Should either be null or not match the evil origin
      expect(origin).not.toBe('http://evil-site.com');
    });
  });

  // ─── Auth: No Token ──────────────────────────────────────

  describe('Protected Routes — No Token', () => {
    it('rejects GET /api/ai/configs without a token', async () => {
      const res = await app.request('/api/ai/configs');
      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.error).toBe('AUTH_INVALID_CREDENTIALS');
      expect(body.statusCode).toBe(401);
    });

    it('rejects POST /api/ai/chat without a token', async () => {
      const res = await jsonRequest(app, 'POST', '/api/ai/chat', {
        body: { config_id: 'test', messages: [{ role: 'user', content: 'hi' }] },
      });
      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.statusCode).toBe(401);
    });
  });

  // ─── Auth: Invalid / Expired Tokens ──────────────────────

  describe('Protected Routes — Invalid Tokens', () => {
    it('rejects requests with a completely invalid token', async () => {
      const res = await jsonRequest(app, 'GET', '/api/ai/configs', {
        token: 'this-is-not-a-jwt',
      });
      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.error).toBe('AUTH_INVALID_TOKEN');
    });

    it('rejects requests with a malformed Bearer header', async () => {
      const res = await app.request('/api/ai/configs', {
        headers: {
          Authorization: 'NotBearer some-token',
        },
      });
      expect(res.status).toBe(401);

      const body = await res.json();
      // Without "Bearer " prefix, token extraction returns null
      expect(body.error).toBe('AUTH_INVALID_CREDENTIALS');
    });

    it('rejects requests with a token signed with wrong secret', async () => {
      // Manually craft a JWT signed with a different secret
      const { SignJWT } = await import('jose');
      const wrongSecret = new TextEncoder().encode('wrong-secret-that-is-long-enough-32-chars');
      const badToken = await new SignJWT({
        sub: '00000000-0000-0000-0000-000000000001',
        email: 'admin@test.local',
        role: 'project_admin',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('15m')
        .setIssuer('syntra')
        .sign(wrongSecret);

      const res = await jsonRequest(app, 'GET', '/api/ai/configs', {
        token: badToken,
      });
      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.error).toBe('AUTH_INVALID_TOKEN');
    });

    it('rejects requests with an expired token', async () => {
      const { SignJWT } = await import('jose');
      const secret = new TextEncoder().encode('test-jwt-secret-at-least-32-characters-long');
      const expiredToken = await new SignJWT({
        sub: '00000000-0000-0000-0000-000000000001',
        email: 'admin@test.local',
        role: 'project_admin',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600) // issued 1 hour ago
        .setExpirationTime(Math.floor(Date.now() / 1000) - 1800) // expired 30 min ago
        .setIssuer('syntra')
        .sign(secret);

      const res = await jsonRequest(app, 'GET', '/api/ai/configs', {
        token: expiredToken,
      });
      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.error).toBe('AUTH_TOKEN_EXPIRED');
    });
  });

  // ─── Auth: Valid Admin Token ─────────────────────────────

  describe('Protected Routes — Valid Admin Token', () => {
    it('accepts GET /api/ai/configs with a valid admin token', async () => {
      const res = await jsonRequest(app, 'GET', '/api/ai/configs', {
        token: adminToken,
      });

      // Should succeed (200) because the DB mock returns an empty array
      expect(res.status).toBe(200);

      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.statusCode).toBe(200);
      expect(Array.isArray(body.data)).toBe(true);
    });
  });

  // ─── Auth: Role-Based Access ─────────────────────────────

  describe('Protected Routes — Role-Based Access', () => {
    it('rejects non-admin user from admin-only endpoints', async () => {
      const res = await jsonRequest(app, 'GET', '/api/ai/configs', {
        token: userToken,
      });
      expect(res.status).toBe(403);

      const body = await res.json();
      expect(body.error).toBe('AUTH_UNAUTHORIZED');
      expect(body.statusCode).toBe(403);
    });
  });
});
