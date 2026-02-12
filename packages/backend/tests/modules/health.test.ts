import { describe, it, expect, vi } from 'vitest';

// Mock the pg pool used by the health route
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
  createDedicatedClient: vi.fn(),
  closeDb: vi.fn(),
}));

import { createTestApp } from '../helpers.js';

describe('Health Module', () => {
  const app = createTestApp();

  describe('GET /api/health', () => {
    it('returns 200 with status ok when database is connected', async () => {
      const res = await app.request('/api/health');
      expect(res.status).toBe(200);

      const body = await res.json();
      expect(body.status).toBe('ok');
      expect(body.version).toBe('2.0.0');
    });

    it('returns a valid ISO timestamp', async () => {
      const before = new Date().toISOString();
      const res = await app.request('/api/health');
      const body = await res.json();
      const after = new Date().toISOString();

      expect(body.timestamp).toBeDefined();
      // Verify it is a valid ISO date string
      expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
      // Verify the timestamp is within the expected range
      expect(body.timestamp >= before).toBe(true);
      expect(body.timestamp <= after).toBe(true);
    });

    it('returns database service status', async () => {
      const res = await app.request('/api/health');
      const body = await res.json();

      expect(body.services).toBeDefined();
      expect(body.services.database).toBe('connected');
    });

    it('returns degraded status when database is unreachable', async () => {
      // Import the mocked module to override behavior for this test
      const { pool } = await import('../../src/db/client.js');
      const mockPool = pool as unknown as { connect: ReturnType<typeof vi.fn> };

      // Make pool.connect throw to simulate DB failure
      mockPool.connect.mockRejectedValueOnce(new Error('Connection refused'));

      const res = await app.request('/api/health');
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.status).toBe('degraded');
      expect(body.services.database).toBe('error');

      // Version and timestamp should still be present
      expect(body.version).toBe('2.0.0');
      expect(body.timestamp).toBeDefined();
    });

    it('responds with JSON content type', async () => {
      const res = await app.request('/api/health');
      const contentType = res.headers.get('content-type');
      expect(contentType).toContain('application/json');
    });
  });
});
