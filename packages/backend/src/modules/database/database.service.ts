import { pool } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

/**
 * Service for database metadata, raw SQL execution, and admin operations.
 */
export class DatabaseService {
  private static instance: DatabaseService;

  static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  /**
   * Execute a raw SQL query (strict mode — SELECT only).
   */
  async executeRawSqlStrict(query: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number }> {
    const trimmed = query.trim();
    // Only allow SELECT, WITH...SELECT, EXPLAIN
    if (!/^(SELECT|WITH|EXPLAIN)\b/i.test(trimmed)) {
      throw new AppError(
        'Only SELECT queries are allowed in strict mode',
        400,
        ERROR_CODES.DB_QUERY_ERROR,
        'Use the unrestricted endpoint for write operations',
      );
    }

    const result = await pool.query(trimmed, params ?? []);
    return { rows: result.rows, rowCount: result.rowCount ?? 0 };
  }

  /**
   * Execute a raw SQL query (unrestricted — any statement).
   */
  async executeRawSqlUnrestricted(query: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number }> {
    const result = await pool.query(query.trim(), params ?? []);
    return { rows: result.rows, rowCount: result.rowCount ?? 0 };
  }

  /**
   * Execute a PostgreSQL function via RPC.
   */
  async executeRpc(functionName: string, params: Record<string, unknown>): Promise<unknown[]> {
    // Validate function name
    if (!/^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*)?$/.test(functionName) || functionName.length > 128) {
      throw new AppError(`Invalid function name: ${functionName}`, 400, ERROR_CODES.INVALID_INPUT);
    }

    const paramKeys = Object.keys(params);
    const paramValues = Object.values(params);

    let query: string;
    if (paramKeys.length === 0) {
      query = `SELECT * FROM ${functionName}()`;
    } else {
      const args = paramKeys.map((key, i) => {
        // Named parameters
        if (!/^[a-z_][a-z0-9_]*$/.test(key)) {
          throw new AppError(`Invalid parameter name: ${key}`, 400, ERROR_CODES.INVALID_INPUT);
        }
        return `"${key}" := $${i + 1}`;
      }).join(', ');
      query = `SELECT * FROM ${functionName}(${args})`;
    }

    const result = await pool.query(query, paramValues);
    return result.rows;
  }

  /**
   * List PostgreSQL functions in the public schema.
   */
  async listFunctions(): Promise<unknown[]> {
    const result = await pool.query(`
      SELECT
        p.proname AS name,
        pg_get_function_arguments(p.oid) AS arguments,
        pg_get_function_result(p.oid) AS return_type,
        d.description
      FROM pg_proc p
      JOIN pg_namespace n ON p.pronamespace = n.oid
      LEFT JOIN pg_description d ON p.oid = d.objoid
      WHERE n.nspname = 'public'
      ORDER BY p.proname
    `);
    return result.rows;
  }

  /**
   * List indexes on public tables.
   */
  async listIndexes(tableName?: string): Promise<unknown[]> {
    let query = `
      SELECT
        i.indexname AS name,
        i.tablename AS table_name,
        i.indexdef AS definition
      FROM pg_indexes i
      WHERE i.schemaname = 'public'
    `;
    const params: unknown[] = [];

    if (tableName) {
      query += ` AND i.tablename = $1`;
      params.push(tableName);
    }

    query += ` ORDER BY i.tablename, i.indexname`;
    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * List RLS policies.
   */
  async listPolicies(tableName?: string): Promise<unknown[]> {
    let query = `
      SELECT
        pol.polname AS name,
        cls.relname AS table_name,
        CASE pol.polcmd
          WHEN 'r' THEN 'SELECT'
          WHEN 'a' THEN 'INSERT'
          WHEN 'w' THEN 'UPDATE'
          WHEN 'd' THEN 'DELETE'
          WHEN '*' THEN 'ALL'
        END AS command,
        pg_get_expr(pol.polqual, pol.polrelid) AS using_expression,
        pg_get_expr(pol.polwithcheck, pol.polrelid) AS with_check_expression
      FROM pg_policy pol
      JOIN pg_class cls ON pol.polrelid = cls.oid
      JOIN pg_namespace nsp ON cls.relnamespace = nsp.oid
      WHERE nsp.nspname = 'public'
    `;
    const params: unknown[] = [];

    if (tableName) {
      query += ` AND cls.relname = $1`;
      params.push(tableName);
    }

    query += ` ORDER BY cls.relname, pol.polname`;
    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * List triggers on public tables.
   */
  async listTriggers(tableName?: string): Promise<unknown[]> {
    let query = `
      SELECT
        t.trigger_name AS name,
        t.event_object_table AS table_name,
        t.event_manipulation AS event,
        t.action_timing AS timing,
        t.action_statement AS statement
      FROM information_schema.triggers t
      WHERE t.trigger_schema = 'public'
    `;
    const params: unknown[] = [];

    if (tableName) {
      query += ` AND t.event_object_table = $1`;
      params.push(tableName);
    }

    query += ` ORDER BY t.event_object_table, t.trigger_name`;
    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * Export database (public schema) as SQL dump.
   */
  async exportDatabase(): Promise<string> {
    // Get all tables
    const tables = await pool.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );

    const parts: string[] = ['-- Syntra Database Export\n-- Generated at: ' + new Date().toISOString() + '\n'];

    for (const { tablename } of tables.rows) {
      // Get CREATE TABLE statement
      const createResult = await pool.query(`
        SELECT 'CREATE TABLE IF NOT EXISTS public."${tablename}" (' ||
          string_agg(
            '"' || column_name || '" ' || data_type ||
            CASE WHEN character_maximum_length IS NOT NULL THEN '(' || character_maximum_length || ')' ELSE '' END ||
            CASE WHEN is_nullable = 'NO' THEN ' NOT NULL' ELSE '' END ||
            CASE WHEN column_default IS NOT NULL THEN ' DEFAULT ' || column_default ELSE '' END,
            ', '
            ORDER BY ordinal_position
          ) || ');' AS ddl
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
      `, [tablename]);

      if (createResult.rows[0]?.ddl) {
        parts.push(`\n-- Table: ${tablename}`);
        parts.push(createResult.rows[0].ddl);
      }

      // Get data
      const data = await pool.query(`SELECT * FROM public."${tablename}"`);
      for (const row of data.rows) {
        const cols = Object.keys(row).map((c) => `"${c}"`).join(', ');
        const vals = Object.values(row).map((v) => {
          if (v === null) return 'NULL';
          if (typeof v === 'number' || typeof v === 'boolean') return String(v);
          if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'`;
          return `'${String(v).replace(/'/g, "''")}'`;
        }).join(', ');
        parts.push(`INSERT INTO public."${tablename}" (${cols}) VALUES (${vals});`);
      }
    }

    return parts.join('\n');
  }

  /**
   * Import SQL statements.
   */
  async importSql(sqlContent: string): Promise<{ statements_executed: number }> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Split by semicolons, filter empty
      const statements = sqlContent
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith('--'));

      let count = 0;
      for (const stmt of statements) {
        await client.query(stmt);
        count++;
      }

      await client.query('COMMIT');
      return { statements_executed: count };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
