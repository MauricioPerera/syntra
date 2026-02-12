import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { DatabaseTableService } from './database-table.service.js';

export const tablesRoute = new Hono<AppContext>();
const tableService = DatabaseTableService.getInstance();

// GET /api/database/tables — List all user tables
tablesRoute.get('/', verifyAdmin, async (c) => {
  const tables = await tableService.listTables();
  return successResponse(c, tables);
});

// POST /api/database/tables — Create a new table
tablesRoute.post('/', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { name, columns, enable_rls } = body;

  if (!name || !Array.isArray(columns) || columns.length === 0) {
    throw new AppError('Table name and at least one column are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  await tableService.createTable(name, columns, enable_rls);
  return successResponse(c, { message: `Table '${name}' created`, table_name: name }, 201);
});

// GET /api/database/tables/:tableName/schema — Get table schema
tablesRoute.get('/:tableName/schema', verifyAdmin, async (c) => {
  const tableName = c.req.param('tableName');
  const schema = await tableService.getTableSchema(tableName);
  return successResponse(c, schema);
});

// PATCH /api/database/tables/:tableName/schema — Alter table
tablesRoute.patch('/:tableName/schema', verifyAdmin, async (c) => {
  const tableName = c.req.param('tableName');
  const body = await c.req.json();

  await tableService.alterTable(tableName, {
    addColumns: body.add_columns,
    dropColumns: body.drop_columns,
    renameColumns: body.rename_columns,
    renameTable: body.rename_table,
  });

  return successResponse(c, { message: `Table '${tableName}' altered` });
});

// DELETE /api/database/tables/:tableName — Drop table
tablesRoute.delete('/:tableName', verifyAdmin, async (c) => {
  const tableName = c.req.param('tableName');
  await tableService.dropTable(tableName);
  return successResponse(c, { message: `Table '${tableName}' dropped` });
});
