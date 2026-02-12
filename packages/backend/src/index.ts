import { env } from './env.js';
import { createApp } from './app.js';
import { db } from './db/client.js';
import { runMigrations } from './db/migrator.js';
import { logger } from './lib/logger.js';
import { closeDb } from './db/client.js';

async function start() {
  logger.info('Starting Syntra...');

  // 1. Run database migrations
  logger.info('Running database migrations...');
  await runMigrations(db);

  // 2. Create Hono app
  const app = createApp();

  // 3. Start server
  const server = Bun.serve({
    port: env.PORT,
    fetch: app.fetch,
  });

  logger.info(`Syntra listening on http://localhost:${server.port}`);

  // 4. Graceful shutdown
  const shutdown = async () => {
    logger.info('Shutting down...');
    server.stop();
    await closeDb();
    logger.info('Goodbye');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  logger.fatal({ err }, 'Failed to start Syntra');
  process.exit(1);
});
