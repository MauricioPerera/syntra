import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyUser } from '../../middleware/auth.js';
import { successResponse } from '../../lib/response.js';
import { DatabaseService } from './database.service.js';

export const rpcRoute = new Hono<AppContext>();
const databaseService = DatabaseService.getInstance();

// POST /api/database/rpc/:functionName — Execute a PostgreSQL function
rpcRoute.post('/:functionName', verifyUser, async (c) => {
  const functionName = c.req.param('functionName');
  const body = await c.req.json().catch(() => ({}));
  const params = body.params ?? body;

  const result = await databaseService.executeRpc(functionName, params);
  return successResponse(c, result);
});
