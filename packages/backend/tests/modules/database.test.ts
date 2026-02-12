import { createTestApp, getAdminToken, getUserToken, jsonRequest } from '../helpers.js';

// ── Mock services — use vi.hoisted() so variables are available inside vi.mock() factories ──

const { mockTableService, mockRecordService, mockDatabaseService } = vi.hoisted(() => ({
  mockTableService: {
    listTables: vi.fn().mockResolvedValue([
      { name: 'users', schema: 'public' },
      { name: 'posts', schema: 'public' },
    ]),
    getTableSchema: vi.fn().mockResolvedValue({
      columns: [
        { name: 'id', type: 'uuid', nullable: false },
        { name: 'name', type: 'text', nullable: true },
      ],
    }),
    createTable: vi.fn().mockResolvedValue(undefined),
    alterTable: vi.fn().mockResolvedValue(undefined),
    dropTable: vi.fn().mockResolvedValue(undefined),
  },
  mockRecordService: {
    select: vi.fn().mockResolvedValue({ data: [], count: 0 }),
    insert: vi.fn().mockResolvedValue([{ id: '1', name: 'test' }]),
    update: vi.fn().mockResolvedValue([{ id: '1', name: 'updated' }]),
    delete: vi.fn().mockResolvedValue([{ id: '1' }]),
    bulkUpsert: vi.fn().mockResolvedValue([{ id: '1' }]),
  },
  mockDatabaseService: {
    listFunctions: vi.fn().mockResolvedValue([]),
    listIndexes: vi.fn().mockResolvedValue([]),
    listPolicies: vi.fn().mockResolvedValue([]),
    listTriggers: vi.fn().mockResolvedValue([]),
    executeRawSqlStrict: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    executeRawSqlUnrestricted: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    exportDatabase: vi.fn().mockResolvedValue('-- SQL dump'),
    importSql: vi.fn().mockResolvedValue({ statements: 1 }),
  },
}));

vi.mock('../../src/modules/database/database-table.service.js', () => ({
  DatabaseTableService: {
    getInstance: () => mockTableService,
  },
}));

vi.mock('../../src/modules/database/record.service.js', () => ({
  RecordService: {
    getInstance: () => mockRecordService,
  },
}));

vi.mock('../../src/modules/database/database.service.js', () => ({
  DatabaseService: {
    getInstance: () => mockDatabaseService,
  },
}));

// ── Tests ──

describe('Database module', () => {
  const app = createTestApp();
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    adminToken = await getAdminToken();
    userToken = await getUserToken();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ─────────────────────────────────────────────
  // Tables endpoints (admin-only)
  // ─────────────────────────────────────────────

  describe('GET /api/database/tables', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'GET', '/api/database/tables');

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.statusCode).toBe(401);
    });

    it('returns 403 when accessed with a regular user token', async () => {
      const res = await jsonRequest(app, 'GET', '/api/database/tables', {
        token: userToken,
      });

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe('AUTH_UNAUTHORIZED');
    });

    it('returns 200 with table list for admin', async () => {
      const res = await jsonRequest(app, 'GET', '/api/database/tables', {
        token: adminToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.statusCode).toBe(200);
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.data).toHaveLength(2);
      expect(mockTableService.listTables).toHaveBeenCalledOnce();
    });
  });

  describe('POST /api/database/tables', () => {
    it('returns 400 when table name is missing', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/tables', {
        token: adminToken,
        body: { columns: [{ name: 'id', type: 'uuid' }] },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('INVALID_INPUT');
      expect(mockTableService.createTable).not.toHaveBeenCalled();
    });

    it('returns 400 when columns are missing', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/tables', {
        token: adminToken,
        body: { name: 'test_table' },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('INVALID_INPUT');
    });

    it('returns 201 with valid table definition', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/tables', {
        token: adminToken,
        body: {
          name: 'test_table',
          columns: [{ name: 'id', type: 'uuid' }],
          enable_rls: true,
        },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.table_name).toBe('test_table');
      expect(mockTableService.createTable).toHaveBeenCalledWith(
        'test_table',
        [{ name: 'id', type: 'uuid' }],
        true,
      );
    });
  });

  describe('GET /api/database/tables/:tableName/schema', () => {
    it('returns 200 with column schema for admin', async () => {
      const res = await jsonRequest(app, 'GET', '/api/database/tables/users/schema', {
        token: adminToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.columns).toBeDefined();
      expect(mockTableService.getTableSchema).toHaveBeenCalledWith('users');
    });
  });

  // ─────────────────────────────────────────────
  // Records endpoints (user auth)
  // ─────────────────────────────────────────────

  describe('GET /api/database/records/:tableName', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'GET', '/api/database/records/posts');

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.statusCode).toBe(401);
    });

    it('returns 200 with records for authenticated user', async () => {
      const res = await jsonRequest(app, 'GET', '/api/database/records/posts', {
        token: userToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.pagination).toBeDefined();
      expect(body.pagination.limit).toBe(100);
      expect(body.pagination.offset).toBe(0);
      expect(mockRecordService.select).toHaveBeenCalledWith('posts', expect.objectContaining({
        limit: 100,
        offset: 0,
      }));
    });

    it('passes query params as filters and pagination', async () => {
      const res = await app.request(
        '/api/database/records/posts?select=id,title&limit=10&offset=5&status=eq.published',
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${userToken}`,
            'Content-Type': 'application/json',
          },
        },
      );

      expect(res.status).toBe(200);
      expect(mockRecordService.select).toHaveBeenCalledWith(
        'posts',
        expect.objectContaining({
          columns: 'id,title',
          limit: 10,
          offset: 5,
          filters: { status: 'eq.published' },
        }),
      );
    });
  });

  describe('POST /api/database/records/:tableName', () => {
    it('returns 201 when inserting a single record', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/records/posts', {
        token: userToken,
        body: { title: 'Hello', content: 'World' },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.statusCode).toBe(201);
      expect(mockRecordService.insert).toHaveBeenCalledWith(
        'posts',
        [{ title: 'Hello', content: 'World' }],
        expect.any(Object),
      );
    });

    it('returns 201 when inserting multiple records', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/records/posts', {
        token: userToken,
        body: {
          records: [
            { title: 'Post 1' },
            { title: 'Post 2' },
          ],
        },
      });

      expect(res.status).toBe(201);
      expect(mockRecordService.insert).toHaveBeenCalledWith(
        'posts',
        [{ title: 'Post 1' }, { title: 'Post 2' }],
        expect.any(Object),
      );
    });
  });

  // ─────────────────────────────────────────────
  // Advance endpoints (admin-only)
  // ─────────────────────────────────────────────

  describe('POST /api/database/advance/rawsql', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/advance/rawsql', {
        body: { query: 'SELECT 1' },
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
    });

    it('returns 400 when query is missing', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/advance/rawsql', {
        token: adminToken,
        body: {},
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('INVALID_INPUT');
      expect(mockDatabaseService.executeRawSqlStrict).not.toHaveBeenCalled();
    });

    it('returns 200 with query results for admin', async () => {
      const res = await jsonRequest(app, 'POST', '/api/database/advance/rawsql', {
        token: adminToken,
        body: { query: 'SELECT * FROM users', params: [] },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data).toEqual({ rows: [], rowCount: 0 });
      expect(mockDatabaseService.executeRawSqlStrict).toHaveBeenCalledWith(
        'SELECT * FROM users',
        [],
      );
    });
  });

  // ─────────────────────────────────────────────
  // DELETE /api/database/tables/:tableName
  // ─────────────────────────────────────────────

  describe('DELETE /api/database/tables/:tableName', () => {
    it('drops a table and returns success for admin', async () => {
      const res = await jsonRequest(app, 'DELETE', '/api/database/tables/old_table', {
        token: adminToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.message).toContain('old_table');
      expect(mockTableService.dropTable).toHaveBeenCalledWith('old_table');
    });
  });
});
