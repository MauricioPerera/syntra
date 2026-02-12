import { createTestApp, getAdminToken, jsonRequest } from '../helpers.js';

// Mock the DB client so pool.connect() works in health route
vi.mock('../../src/db/client.js', () => ({
  pool: {
    connect: vi.fn().mockResolvedValue({
      query: vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
      release: vi.fn(),
    }),
  },
  db: {
    selectFrom: vi.fn().mockReturnThis(),
    selectAll: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue([]),
    executeTakeFirst: vi.fn().mockResolvedValue(null),
  },
}));

describe('Cross-cutting API behavior', () => {
  const app = createTestApp();
  let adminToken: string;

  beforeAll(async () => {
    adminToken = await getAdminToken();
  });

  // ─────────────────────────────────────────────
  // 404 handling
  // ─────────────────────────────────────────────

  describe('Unknown endpoints', () => {
    it('returns 404 with proper error format for unknown GET path', async () => {
      const res = await jsonRequest(app, 'GET', '/api/does-not-exist');

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe('NOT_FOUND');
      expect(body.message).toContain('/api/does-not-exist');
      expect(body.statusCode).toBe(404);
    });

    it('returns 404 for unknown POST path', async () => {
      const res = await jsonRequest(app, 'POST', '/api/nonexistent', {
        body: { data: 'test' },
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe('NOT_FOUND');
      expect(body.message).toContain('POST');
    });

    it('includes nextActions hint in 404 response', async () => {
      const res = await jsonRequest(app, 'GET', '/api/unknown');
      const body = await res.json();

      expect(body.nextActions).toBeDefined();
      expect(typeof body.nextActions).toBe('string');
    });

    it('returns 404 for paths outside /api prefix', async () => {
      const res = await jsonRequest(app, 'GET', '/random-path');

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe('NOT_FOUND');
    });
  });

  // ─────────────────────────────────────────────
  // CORS
  // ─────────────────────────────────────────────

  describe('CORS headers', () => {
    it('responds to OPTIONS preflight with CORS headers', async () => {
      const res = await app.request('/api/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:3000',
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'Content-Type, Authorization',
        },
      });

      // Preflight should succeed (200 or 204)
      expect(res.status).toBeLessThan(300);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeDefined();
      expect(res.headers.get('Access-Control-Allow-Methods')).toBeDefined();
    });

    it('includes allowed headers in CORS response', async () => {
      const res = await app.request('/api/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'http://localhost:3000',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Authorization',
        },
      });

      const allowedHeaders = res.headers.get('Access-Control-Allow-Headers') ?? '';
      expect(allowedHeaders.toLowerCase()).toContain('authorization');
      expect(allowedHeaders.toLowerCase()).toContain('content-type');
    });
  });

  // ─────────────────────────────────────────────
  // Consistent response format
  // ─────────────────────────────────────────────

  describe('Response format consistency', () => {
    it('health endpoint returns { status, version, timestamp, services } shape', async () => {
      const res = await jsonRequest(app, 'GET', '/api/health');

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveProperty('status', 'ok');
      expect(body).toHaveProperty('version', '2.0.0');
      expect(body).toHaveProperty('timestamp');
      expect(body).toHaveProperty('services');
      expect(body.services).toHaveProperty('database', 'connected');
    });

    it('error responses have { error, message, statusCode } shape', async () => {
      const res = await jsonRequest(app, 'GET', '/api/does-not-exist');

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body).toHaveProperty('error');
      expect(body).toHaveProperty('message');
      expect(body).toHaveProperty('statusCode');
      expect(typeof body.error).toBe('string');
      expect(typeof body.message).toBe('string');
      expect(typeof body.statusCode).toBe('number');
    });

    it('auth error responses follow the error format', async () => {
      // Hit a protected endpoint without a token
      const res = await jsonRequest(app, 'GET', '/api/database/tables');

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body).toHaveProperty('error');
      expect(body).toHaveProperty('message');
      expect(body).toHaveProperty('statusCode', 401);
    });
  });

  // ─────────────────────────────────────────────
  // Invalid request bodies
  // ─────────────────────────────────────────────

  describe('Invalid JSON handling', () => {
    it('returns an error when request body is malformed JSON', async () => {
      const res = await app.request('/api/database/tables', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: '{invalid json!!!',
      });

      // Malformed JSON results in an error status (SyntaxError caught by error handler)
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThanOrEqual(500);
    });
  });
});
