import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse } from '../../lib/response.js';
import { tablesRoute } from './tables.route.js';
import { recordsRoute } from './records.route.js';
import { rpcRoute } from './rpc.route.js';
import { advanceRoute } from './advance.route.js';
import { DatabaseService } from './database.service.js';

export const databaseRoute = new Hono<AppContext>();
const databaseService = DatabaseService.getInstance();

// Mount sub-routes
databaseRoute.route('/tables', tablesRoute);
databaseRoute.route('/records', recordsRoute);
databaseRoute.route('/rpc', rpcRoute);
databaseRoute.route('/advance', advanceRoute);

// ── Database Metadata ──

// GET /api/database/functions — List PostgreSQL functions
databaseRoute.get('/functions', verifyAdmin, async (c) => {
  const functions = await databaseService.listFunctions();
  return successResponse(c, functions);
});

// GET /api/database/indexes — List indexes
databaseRoute.get('/indexes', verifyAdmin, async (c) => {
  const tableName = c.req.query('table') ?? undefined;
  const indexes = await databaseService.listIndexes(tableName);
  return successResponse(c, indexes);
});

// GET /api/database/policies — List RLS policies
databaseRoute.get('/policies', verifyAdmin, async (c) => {
  const tableName = c.req.query('table') ?? undefined;
  const policies = await databaseService.listPolicies(tableName);
  return successResponse(c, policies);
});

// GET /api/database/triggers — List triggers
databaseRoute.get('/triggers', verifyAdmin, async (c) => {
  const tableName = c.req.query('table') ?? undefined;
  const triggers = await databaseService.listTriggers(tableName);
  return successResponse(c, triggers);
});
