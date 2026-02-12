import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { DatabaseService } from './database.service.js';
import { RecordService } from './record.service.js';

export const advanceRoute = new Hono<AppContext>();
const databaseService = DatabaseService.getInstance();
const recordService = RecordService.getInstance();

// POST /api/database/advance/rawsql — Execute raw SQL (strict: SELECT only)
advanceRoute.post('/rawsql', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { query, params } = body;

  if (!query) {
    throw new AppError('Query is required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await databaseService.executeRawSqlStrict(query, params);
  return successResponse(c, result);
});

// POST /api/database/advance/rawsql/unrestricted — Execute any SQL
advanceRoute.post('/rawsql/unrestricted', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { query, params } = body;

  if (!query) {
    throw new AppError('Query is required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await databaseService.executeRawSqlUnrestricted(query, params);
  return successResponse(c, result);
});

// POST /api/database/advance/export — Export database as SQL
advanceRoute.post('/export', verifyAdmin, async (c) => {
  const sqlDump = await databaseService.exportDatabase();
  return new Response(sqlDump, {
    headers: {
      'Content-Type': 'application/sql',
      'Content-Disposition': 'attachment; filename="syntra-export.sql"',
    },
  });
});

// POST /api/database/advance/import — Import SQL statements
advanceRoute.post('/import', verifyAdmin, async (c) => {
  const contentType = c.req.header('Content-Type') ?? '';

  let sqlContent: string;
  if (contentType.includes('application/json')) {
    const body = await c.req.json();
    sqlContent = body.sql;
  } else {
    sqlContent = await c.req.text();
  }

  if (!sqlContent) {
    throw new AppError('SQL content is required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await databaseService.importSql(sqlContent);
  return successResponse(c, result);
});

// POST /api/database/advance/bulk-upsert/:tableName — Bulk upsert
advanceRoute.post('/bulk-upsert/:tableName', verifyAdmin, async (c) => {
  const tableName = c.req.param('tableName');
  const body = await c.req.json();
  const { records, conflict_columns, update_columns } = body;

  if (!Array.isArray(records) || records.length === 0) {
    throw new AppError('records must be a non-empty array', 400, ERROR_CODES.INVALID_INPUT);
  }
  if (!Array.isArray(conflict_columns) || conflict_columns.length === 0) {
    throw new AppError('conflict_columns must be a non-empty array', 400, ERROR_CODES.INVALID_INPUT);
  }

  const data = await recordService.bulkUpsert(tableName, records, conflict_columns, update_columns);
  return successResponse(c, data);
});
