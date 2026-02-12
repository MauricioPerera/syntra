import { Hono } from 'hono';
import { pool } from '../../db/client.js';

export const healthRoute = new Hono();

healthRoute.get('/', async (c) => {
  let dbStatus = 'disconnected';
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    dbStatus = 'connected';
  } catch {
    dbStatus = 'error';
  }

  const status = dbStatus === 'connected' ? 'ok' : 'degraded';

  return c.json({
    status,
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    services: {
      database: dbStatus,
    },
  });
});
