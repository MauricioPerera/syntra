import { sql } from 'kysely';
import { pool } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

/**
 * Native record CRUD service replacing PostgREST.
 * Translates PostgREST-style query operators to parameterized SQL via pg.
 * All queries are fully parameterized — zero SQL injection by design.
 */
export class RecordService {
  private static instance: RecordService;

  static getInstance(): RecordService {
    if (!RecordService.instance) {
      RecordService.instance = new RecordService();
    }
    return RecordService.instance;
  }

  /**
   * Validate table name to prevent SQL injection.
   * Only allows lowercase alphanumeric + underscores, in public schema.
   */
  private validateTableName(name: string): string {
    if (!/^[a-z_][a-z0-9_]*$/.test(name) || name.length > 63) {
      throw new AppError(`Invalid table name: ${name}`, 400, ERROR_CODES.DB_INVALID_TABLE_NAME);
    }
    return `public."${name}"`;
  }

  /**
   * Validate column name to prevent SQL injection.
   */
  private validateColumnName(name: string): string {
    if (!/^[a-z_][a-z0-9_.]*$/.test(name) || name.length > 128) {
      throw new AppError(`Invalid column name: ${name}`, 400, ERROR_CODES.DB_INVALID_COLUMN_NAME);
    }
    return `"${name}"`;
  }

  /**
   * Parse PostgREST-style filter string: "operator.value"
   * Examples: "eq.hello", "gt.5", "in.(a,b,c)", "is.null", "like.*pattern*"
   */
  private parseFilter(filterStr: string): { operator: string; value: string } {
    const dotIndex = filterStr.indexOf('.');
    if (dotIndex === -1) {
      throw new AppError(`Invalid filter format: ${filterStr}`, 400, ERROR_CODES.INVALID_INPUT);
    }
    return {
      operator: filterStr.slice(0, dotIndex),
      value: filterStr.slice(dotIndex + 1),
    };
  }

  /**
   * Build WHERE clause from PostgREST-style query parameters.
   * Returns [whereClause, params] tuple.
   */
  private buildWhereClause(
    filters: Record<string, string>,
    paramOffset: number = 1,
  ): { clause: string; params: unknown[] } {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIdx = paramOffset;

    for (const [column, filterStr] of Object.entries(filters)) {
      const col = this.validateColumnName(column);
      const { operator, value } = this.parseFilter(filterStr);

      switch (operator) {
        case 'eq':
          conditions.push(`${col} = $${paramIdx++}`);
          params.push(value);
          break;
        case 'neq':
          conditions.push(`${col} != $${paramIdx++}`);
          params.push(value);
          break;
        case 'gt':
          conditions.push(`${col} > $${paramIdx++}`);
          params.push(value);
          break;
        case 'gte':
          conditions.push(`${col} >= $${paramIdx++}`);
          params.push(value);
          break;
        case 'lt':
          conditions.push(`${col} < $${paramIdx++}`);
          params.push(value);
          break;
        case 'lte':
          conditions.push(`${col} <= $${paramIdx++}`);
          params.push(value);
          break;
        case 'like':
          conditions.push(`${col} LIKE $${paramIdx++}`);
          params.push(value.replace(/\*/g, '%'));
          break;
        case 'ilike':
          conditions.push(`${col} ILIKE $${paramIdx++}`);
          params.push(value.replace(/\*/g, '%'));
          break;
        case 'is': {
          const lower = value.toLowerCase();
          if (lower === 'null') {
            conditions.push(`${col} IS NULL`);
          } else if (lower === 'true') {
            conditions.push(`${col} IS TRUE`);
          } else if (lower === 'false') {
            conditions.push(`${col} IS FALSE`);
          } else {
            throw new AppError(`Invalid IS value: ${value}`, 400, ERROR_CODES.INVALID_INPUT);
          }
          break;
        }
        case 'in': {
          // Parse "(a,b,c)" format
          const match = value.match(/^\((.+)\)$/);
          if (!match) {
            throw new AppError(`Invalid IN value: ${value}. Expected format: (val1,val2,...)`, 400, ERROR_CODES.INVALID_INPUT);
          }
          const values = match[1].split(',').map((v) => v.trim());
          const placeholders = values.map(() => `$${paramIdx++}`).join(', ');
          conditions.push(`${col} IN (${placeholders})`);
          params.push(...values);
          break;
        }
        case 'cs': // contains (for arrays/jsonb)
          conditions.push(`${col} @> $${paramIdx++}`);
          params.push(value);
          break;
        case 'cd': // contained by
          conditions.push(`${col} <@ $${paramIdx++}`);
          params.push(value);
          break;
        case 'ov': // overlap (for arrays)
          conditions.push(`${col} && $${paramIdx++}`);
          params.push(value);
          break;
        case 'not': {
          // not.eq.value, not.is.null, etc.
          const inner = this.parseFilter(value);
          const result = this.buildWhereClause({ [column]: `${inner.operator}.${inner.value}` }, paramIdx);
          conditions.push(`NOT (${result.clause})`);
          params.push(...result.params);
          paramIdx += result.params.length;
          break;
        }
        default:
          throw new AppError(`Unknown filter operator: ${operator}`, 400, ERROR_CODES.INVALID_INPUT);
      }
    }

    return {
      clause: conditions.length > 0 ? conditions.join(' AND ') : '1=1',
      params,
    };
  }

  /**
   * SELECT records with PostgREST-compatible query parameters.
   */
  async select(
    tableName: string,
    options: {
      columns?: string;       // "col1,col2,col3" or "*"
      filters?: Record<string, string>;  // { column: "operator.value" }
      order?: string;          // "col1.asc,col2.desc"
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<{ data: unknown[]; count: number }> {
    const table = this.validateTableName(tableName);

    // Build column selection
    const selectCols = options.columns && options.columns !== '*'
      ? options.columns.split(',').map((c) => this.validateColumnName(c.trim())).join(', ')
      : '*';

    // Build WHERE
    const { clause: whereClause, params } = this.buildWhereClause(options.filters ?? {});

    // Build ORDER BY
    let orderClause = '';
    if (options.order) {
      const orderParts = options.order.split(',').map((part) => {
        const [col, dir] = part.trim().split('.');
        const validCol = this.validateColumnName(col);
        const direction = dir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';
        return `${validCol} ${direction}`;
      });
      orderClause = `ORDER BY ${orderParts.join(', ')}`;
    }

    // Build LIMIT/OFFSET
    const limitClause = options.limit != null ? `LIMIT ${Math.max(0, Math.min(options.limit, 10000))}` : '';
    const offsetClause = options.offset != null ? `OFFSET ${Math.max(0, options.offset)}` : '';

    // Count query (parallel)
    const countQuery = `SELECT COUNT(*)::int as count FROM ${table} WHERE ${whereClause}`;
    const dataQuery = `SELECT ${selectCols} FROM ${table} WHERE ${whereClause} ${orderClause} ${limitClause} ${offsetClause}`;

    const client = await pool.connect();
    try {
      const [countResult, dataResult] = await Promise.all([
        client.query(countQuery, params),
        client.query(dataQuery, params),
      ]);

      return {
        data: dataResult.rows,
        count: countResult.rows[0]?.count ?? 0,
      };
    } finally {
      client.release();
    }
  }

  /**
   * INSERT records.
   */
  async insert(
    tableName: string,
    records: Record<string, unknown>[],
    options: {
      returning?: string[];
      onConflict?: {
        columns: string[];
        action: 'ignore' | 'update';
        updateColumns?: string[];
      };
    } = {},
  ): Promise<unknown[]> {
    if (records.length === 0) return [];
    const table = this.validateTableName(tableName);

    // Get all unique column names from records
    const columns = [...new Set(records.flatMap((r) => Object.keys(r)))];
    const validatedCols = columns.map((c) => this.validateColumnName(c));

    // Build parameterized VALUES
    const params: unknown[] = [];
    const valueRows: string[] = [];
    let paramIdx = 1;

    for (const record of records) {
      const row: string[] = [];
      for (const col of columns) {
        row.push(`$${paramIdx++}`);
        params.push(record[col] !== undefined ? record[col] : null);
      }
      valueRows.push(`(${row.join(', ')})`);
    }

    // Build ON CONFLICT clause
    let conflictClause = '';
    if (options.onConflict) {
      const conflictCols = options.onConflict.columns.map((c) => this.validateColumnName(c)).join(', ');
      if (options.onConflict.action === 'ignore') {
        conflictClause = `ON CONFLICT (${conflictCols}) DO NOTHING`;
      } else {
        const updateCols = (options.onConflict.updateColumns ?? columns)
          .map((c) => {
            const vc = this.validateColumnName(c);
            return `${vc} = EXCLUDED.${vc}`;
          })
          .join(', ');
        conflictClause = `ON CONFLICT (${conflictCols}) DO UPDATE SET ${updateCols}`;
      }
    }

    // Build RETURNING clause
    const returningClause = options.returning
      ? `RETURNING ${options.returning.map((c) => this.validateColumnName(c)).join(', ')}`
      : 'RETURNING *';

    const query = `INSERT INTO ${table} (${validatedCols.join(', ')}) VALUES ${valueRows.join(', ')} ${conflictClause} ${returningClause}`;

    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * UPDATE records matching filters.
   */
  async update(
    tableName: string,
    data: Record<string, unknown>,
    filters: Record<string, string>,
    returning?: string[],
  ): Promise<unknown[]> {
    const table = this.validateTableName(tableName);
    const columns = Object.keys(data);
    if (columns.length === 0) {
      throw new AppError('No data to update', 400, ERROR_CODES.INVALID_INPUT);
    }

    const params: unknown[] = [];
    let paramIdx = 1;

    // Build SET clause
    const setClauses = columns.map((col) => {
      const vc = this.validateColumnName(col);
      params.push(data[col]);
      return `${vc} = $${paramIdx++}`;
    });

    // Build WHERE clause
    const { clause: whereClause, params: whereParams } = this.buildWhereClause(filters, paramIdx);
    params.push(...whereParams);

    const returningClause = returning
      ? `RETURNING ${returning.map((c) => this.validateColumnName(c)).join(', ')}`
      : 'RETURNING *';

    const query = `UPDATE ${table} SET ${setClauses.join(', ')} WHERE ${whereClause} ${returningClause}`;

    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * DELETE records matching filters.
   */
  async delete(
    tableName: string,
    filters: Record<string, string>,
    returning?: string[],
  ): Promise<unknown[]> {
    const table = this.validateTableName(tableName);

    const { clause: whereClause, params } = this.buildWhereClause(filters);

    if (whereClause === '1=1') {
      throw new AppError('DELETE without filters is not allowed. Use filters or raw SQL.', 400, ERROR_CODES.INVALID_INPUT);
    }

    const returningClause = returning
      ? `RETURNING ${returning.map((c) => this.validateColumnName(c)).join(', ')}`
      : 'RETURNING *';

    const query = `DELETE FROM ${table} WHERE ${whereClause} ${returningClause}`;

    const result = await pool.query(query, params);
    return result.rows;
  }

  /**
   * Bulk upsert records.
   */
  async bulkUpsert(
    tableName: string,
    records: Record<string, unknown>[],
    conflictColumns: string[],
    updateColumns?: string[],
  ): Promise<unknown[]> {
    return this.insert(tableName, records, {
      onConflict: {
        columns: conflictColumns,
        action: 'update',
        updateColumns,
      },
    });
  }
}
