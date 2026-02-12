import { db } from '../../db/client.js';
import { sql } from 'kysely';

export class LogService {
  private static instance: LogService;

  static getInstance(): LogService {
    if (!LogService.instance) {
      LogService.instance = new LogService();
    }
    return LogService.instance;
  }

  /**
   * List audit logs with pagination and optional filters.
   */
  async listAuditLogs(options: {
    limit?: number;
    offset?: number;
    module?: string;
    action?: string;
    actor?: string;
  } = {}) {
    const limit = Math.min(options.limit ?? 50, 500);
    const offset = options.offset ?? 0;

    let query = db
      .selectFrom('system.audit_logs')
      .selectAll();

    let countQuery = db
      .selectFrom('system.audit_logs')
      .select(db.fn.count('id').as('count'));

    if (options.module) {
      query = query.where('module', '=', options.module);
      countQuery = countQuery.where('module', '=', options.module);
    }

    if (options.action) {
      query = query.where('action', '=', options.action);
      countQuery = countQuery.where('action', '=', options.action);
    }

    if (options.actor) {
      query = query.where('actor', '=', options.actor);
      countQuery = countQuery.where('actor', '=', options.actor);
    }

    const [logs, countResult] = await Promise.all([
      query.orderBy('created_at', 'desc').limit(limit).offset(offset).execute(),
      countQuery.executeTakeFirst(),
    ]);

    return { logs, total: Number(countResult?.count ?? 0) };
  }

  /**
   * Create a new audit log entry.
   */
  async createAuditLog(data: {
    actor: string;
    action: string;
    module: string;
    details?: Record<string, unknown> | null;
    ip_address?: string | null;
  }) {
    return db
      .insertInto('system.audit_logs')
      .values({
        actor: data.actor,
        action: data.action,
        module: data.module,
        details: data.details ?? null,
        ip_address: data.ip_address ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * Get aggregate log counts grouped by module.
   */
  async getLogStats() {
    const stats = await db
      .selectFrom('system.audit_logs')
      .select([
        'module',
        db.fn.count('id').as('count'),
      ])
      .groupBy('module')
      .orderBy('count', 'desc')
      .execute();

    return stats.map((row) => ({
      module: row.module,
      count: Number(row.count),
    }));
  }
}
