import { pool } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import type { ColumnDefinition } from '@syntra/shared/schemas/database.schema.js';

/**
 * Service for DDL operations on user tables (public schema).
 * All identifiers are quoted to prevent SQL injection.
 */
export class DatabaseTableService {
  private static instance: DatabaseTableService;

  static getInstance(): DatabaseTableService {
    if (!DatabaseTableService.instance) {
      DatabaseTableService.instance = new DatabaseTableService();
    }
    return DatabaseTableService.instance;
  }

  private validateName(name: string): string {
    if (!/^[a-z_][a-z0-9_]*$/.test(name) || name.length > 63) {
      throw new AppError(`Invalid identifier: ${name}`, 400, ERROR_CODES.DB_INVALID_TABLE_NAME);
    }
    return name;
  }

  /**
   * List user tables in the public schema.
   */
  async listTables(): Promise<Array<{ table_name: string; row_count: number }>> {
    const result = await pool.query(`
      SELECT
        t.tablename AS table_name,
        COALESCE(s.n_live_tup, 0)::int AS row_count
      FROM pg_tables t
      LEFT JOIN pg_stat_user_tables s
        ON t.tablename = s.relname AND t.schemaname = s.schemaname
      WHERE t.schemaname = 'public'
      ORDER BY t.tablename
    `);
    return result.rows;
  }

  /**
   * Get table schema (columns, types, constraints).
   */
  async getTableSchema(tableName: string): Promise<{
    table_name: string;
    columns: Array<{
      name: string;
      type: string;
      nullable: boolean;
      default_value: string | null;
      is_primary_key: boolean;
    }>;
  }> {
    const name = this.validateName(tableName);

    // Check table exists
    const exists = await pool.query(
      `SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = $1`,
      [name],
    );
    if (exists.rows.length === 0) {
      throw new AppError(`Table '${name}' not found`, 404, ERROR_CODES.DB_TABLE_NOT_FOUND);
    }

    // Get columns
    const columns = await pool.query(`
      SELECT
        c.column_name AS name,
        c.data_type AS type,
        c.is_nullable = 'YES' AS nullable,
        c.column_default AS default_value,
        COALESCE(
          (SELECT true FROM information_schema.table_constraints tc
           JOIN information_schema.key_column_usage kcu
             ON tc.constraint_name = kcu.constraint_name
           WHERE tc.table_schema = 'public'
             AND tc.table_name = $1
             AND tc.constraint_type = 'PRIMARY KEY'
             AND kcu.column_name = c.column_name
           LIMIT 1),
          false
        ) AS is_primary_key
      FROM information_schema.columns c
      WHERE c.table_schema = 'public' AND c.table_name = $1
      ORDER BY c.ordinal_position
    `, [name]);

    return {
      table_name: name,
      columns: columns.rows,
    };
  }

  /**
   * Create a new table.
   */
  async createTable(
    tableName: string,
    columns: ColumnDefinition[],
    enableRls: boolean = false,
  ): Promise<void> {
    const name = this.validateName(tableName);

    // Check if table already exists
    const exists = await pool.query(
      `SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = $1`,
      [name],
    );
    if (exists.rows.length > 0) {
      throw new AppError(`Table '${name}' already exists`, 409, ERROR_CODES.DB_TABLE_ALREADY_EXISTS);
    }

    // Build column definitions
    const colDefs: string[] = [];
    const constraints: string[] = [];

    // Auto-add id if not explicitly defined
    const hasId = columns.some((c) => c.name === 'id');
    if (!hasId) {
      colDefs.push('"id" uuid DEFAULT gen_random_uuid() PRIMARY KEY');
    }

    for (const col of columns) {
      this.validateName(col.name);
      let def = `"${col.name}" ${col.type}`;

      if (col.is_primary_key) {
        def += ' PRIMARY KEY';
      }
      if (!col.nullable) {
        def += ' NOT NULL';
      }
      if (col.is_unique) {
        def += ' UNIQUE';
      }
      if (col.default_value !== undefined) {
        // Sanitize default: only allow safe defaults
        def += ` DEFAULT ${this.sanitizeDefault(col.default_value)}`;
      }
      if (col.references) {
        this.validateName(col.references.table);
        this.validateName(col.references.column);
        constraints.push(
          `FOREIGN KEY ("${col.name}") REFERENCES public."${col.references.table}"("${col.references.column}") ON DELETE ${col.references.on_delete ?? 'NO ACTION'}`,
        );
      }

      colDefs.push(def);
    }

    // Auto-add timestamps if not explicitly defined
    const hasCreatedAt = columns.some((c) => c.name === 'created_at');
    const hasUpdatedAt = columns.some((c) => c.name === 'updated_at');
    if (!hasCreatedAt) {
      colDefs.push('"created_at" timestamptz DEFAULT now() NOT NULL');
    }
    if (!hasUpdatedAt) {
      colDefs.push('"updated_at" timestamptz DEFAULT now() NOT NULL');
    }

    const allDefs = [...colDefs, ...constraints].join(',\n  ');
    let query = `CREATE TABLE public."${name}" (\n  ${allDefs}\n)`;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(query);

      // Add updated_at trigger (uses system.update_updated_at from migration)
      // Use a SAVEPOINT so trigger failure doesn't abort the transaction
      await client.query('SAVEPOINT before_trigger');
      try {
        await client.query(`
          CREATE OR REPLACE TRIGGER update_${name}_updated_at
          BEFORE UPDATE ON public."${name}"
          FOR EACH ROW
          EXECUTE FUNCTION system.update_updated_at()
        `);
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT before_trigger');
      }
      await client.query('RELEASE SAVEPOINT before_trigger').catch(() => {});

      if (enableRls) {
        await client.query(`ALTER TABLE public."${name}" ENABLE ROW LEVEL SECURITY`);
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Alter an existing table.
   */
  async alterTable(
    tableName: string,
    changes: {
      addColumns?: ColumnDefinition[];
      dropColumns?: string[];
      renameColumns?: Array<{ from: string; to: string }>;
      renameTable?: string;
    },
  ): Promise<void> {
    const name = this.validateName(tableName);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      if (changes.addColumns) {
        for (const col of changes.addColumns) {
          this.validateName(col.name);
          let def = `"${col.name}" ${col.type}`;
          if (!col.nullable) def += ' NOT NULL';
          if (col.default_value !== undefined) {
            def += ` DEFAULT ${this.sanitizeDefault(col.default_value)}`;
          }
          await client.query(`ALTER TABLE public."${name}" ADD COLUMN ${def}`);
        }
      }

      if (changes.dropColumns) {
        for (const col of changes.dropColumns) {
          this.validateName(col);
          await client.query(`ALTER TABLE public."${name}" DROP COLUMN "${col}"`);
        }
      }

      if (changes.renameColumns) {
        for (const { from, to } of changes.renameColumns) {
          this.validateName(from);
          this.validateName(to);
          await client.query(`ALTER TABLE public."${name}" RENAME COLUMN "${from}" TO "${to}"`);
        }
      }

      if (changes.renameTable) {
        const newName = this.validateName(changes.renameTable);
        await client.query(`ALTER TABLE public."${name}" RENAME TO "${newName}"`);
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Drop a table.
   */
  async dropTable(tableName: string): Promise<void> {
    const name = this.validateName(tableName);

    const exists = await pool.query(
      `SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = $1`,
      [name],
    );
    if (exists.rows.length === 0) {
      throw new AppError(`Table '${name}' not found`, 404, ERROR_CODES.DB_TABLE_NOT_FOUND);
    }

    await pool.query(`DROP TABLE public."${name}" CASCADE`);
  }

  /**
   * Sanitize a default value expression.
   * Only allows: string literals, numeric literals, boolean, null, now(), gen_random_uuid(), CURRENT_TIMESTAMP.
   */
  private sanitizeDefault(value: string): string {
    const trimmed = value.trim();
    // Null
    if (/^null$/i.test(trimmed)) return 'NULL';
    // Boolean
    if (/^(true|false)$/i.test(trimmed)) return trimmed.toUpperCase();
    // Numeric
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return trimmed;
    // Safe function calls
    if (/^(now\(\)|gen_random_uuid\(\)|current_timestamp|current_date|current_time)$/i.test(trimmed)) {
      return trimmed;
    }
    // String literal (single-quoted, escape single quotes)
    if (/^'.*'$/.test(trimmed)) return trimmed;
    // Wrap as string literal as fallback
    return `'${trimmed.replace(/'/g, "''")}'`;
  }
}
