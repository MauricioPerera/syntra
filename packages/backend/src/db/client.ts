import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { env } from '../env.js';
import type { Database } from './types.js';

const { Pool } = pg;

export const pool = new Pool({
  host: env.POSTGRES_HOST,
  port: env.POSTGRES_PORT,
  database: env.POSTGRES_DB,
  user: env.POSTGRES_USER,
  password: env.POSTGRES_PASSWORD,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

export const db = new Kysely<Database>({
  dialect: new PostgresDialect({ pool }),
});

export async function closeDb(): Promise<void> {
  await db.destroy();
}

/**
 * Create a dedicated pg.Client (not pooled).
 * Used for LISTEN/NOTIFY which requires a persistent connection.
 */
export async function createDedicatedClient(): Promise<pg.Client> {
  return new pg.Client({
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    database: env.POSTGRES_DB,
    user: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
  });
}
