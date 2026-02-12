import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyUser } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { RecordService } from './record.service.js';

export const recordsRoute = new Hono<AppContext>();
const recordService = RecordService.getInstance();

/**
 * Extract PostgREST-style filters from query parameters.
 * Reserved params (select, order, limit, offset) are excluded.
 */
function extractFilters(query: Record<string, string>): Record<string, string> {
  const reserved = new Set(['select', 'order', 'limit', 'offset', 'returning']);
  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (!reserved.has(key)) {
      filters[key] = value;
    }
  }
  return filters;
}

// GET /api/database/records/:tableName — Select records
recordsRoute.get('/:tableName', verifyUser, async (c) => {
  const tableName = c.req.param('tableName');
  const queries = c.req.query();

  const { data, count } = await recordService.select(tableName, {
    columns: queries.select,
    filters: extractFilters(queries),
    order: queries.order,
    limit: queries.limit ? Number(queries.limit) : 100,
    offset: queries.offset ? Number(queries.offset) : 0,
  });

  return paginatedResponse(c, data, {
    limit: queries.limit ? Number(queries.limit) : 100,
    offset: queries.offset ? Number(queries.offset) : 0,
    total: count,
  });
});

// POST /api/database/records/:tableName — Insert records
recordsRoute.post('/:tableName', verifyUser, async (c) => {
  const tableName = c.req.param('tableName');
  const body = await c.req.json();

  // Accept either { records: [...] } or a single object or an array
  let records: Record<string, unknown>[];
  let onConflict = body.on_conflict;
  let returning = body.returning;

  if (body.records) {
    records = body.records;
  } else if (Array.isArray(body)) {
    records = body;
  } else {
    // Single record without wrapper
    const { on_conflict: _, returning: __, ...record } = body;
    records = [record];
  }

  const data = await recordService.insert(tableName, records, {
    returning,
    onConflict: onConflict,
  });

  return successResponse(c, data, 201);
});

// PATCH /api/database/records/:tableName — Update records
recordsRoute.patch('/:tableName', verifyUser, async (c) => {
  const tableName = c.req.param('tableName');
  const queries = c.req.query();
  const body = await c.req.json();
  const filters = extractFilters(queries);

  const { data: updateData, returning } = body;
  const data = await recordService.update(
    tableName,
    updateData ?? body,
    filters,
    returning,
  );

  return successResponse(c, data);
});

// DELETE /api/database/records/:tableName — Delete records
recordsRoute.delete('/:tableName', verifyUser, async (c) => {
  const tableName = c.req.param('tableName');
  const queries = c.req.query();
  const filters = extractFilters(queries);

  const body = await c.req.json().catch(() => ({}));
  const data = await recordService.delete(tableName, filters, body.returning);

  return successResponse(c, data);
});
