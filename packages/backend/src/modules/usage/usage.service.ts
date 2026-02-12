import { db } from '../../db/client.js';
import { sql } from 'kysely';

export class UsageService {
  private static instance: UsageService;

  static getInstance(): UsageService {
    if (!UsageService.instance) {
      UsageService.instance = new UsageService();
    }
    return UsageService.instance;
  }

  /**
   * Record a tool usage event.
   */
  async recordToolUsage(tool_name: string, success: boolean) {
    return db
      .insertInto('system.mcp_usage')
      .values({
        tool_name,
        success,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * Get aggregated usage stats grouped by tool_name.
   */
  async getUsageStats() {
    const rows = await db
      .selectFrom('system.mcp_usage')
      .select([
        'tool_name',
        db.fn.count('id').as('total_calls'),
        sql<number>`SUM(CASE WHEN success = true THEN 1 ELSE 0 END)`.as('success_count'),
        sql<number>`SUM(CASE WHEN success = false THEN 1 ELSE 0 END)`.as('failure_count'),
      ])
      .groupBy('tool_name')
      .orderBy('total_calls', 'desc')
      .execute();

    return rows.map((row) => ({
      tool_name: row.tool_name,
      total_calls: Number(row.total_calls),
      success_count: Number(row.success_count),
      failure_count: Number(row.failure_count),
    }));
  }

  /**
   * List usage records with pagination.
   */
  async listUsage(options: { limit?: number; offset?: number; tool_name?: string } = {}) {
    const limit = Math.min(options.limit ?? 50, 1000);
    const offset = options.offset ?? 0;

    let query = db.selectFrom('system.mcp_usage').selectAll();
    let countQuery = db.selectFrom('system.mcp_usage').select(db.fn.count('id').as('count'));

    if (options.tool_name) {
      query = query.where('tool_name', '=', options.tool_name);
      countQuery = countQuery.where('tool_name', '=', options.tool_name);
    }

    const [records, countResult] = await Promise.all([
      query.orderBy('created_at', 'desc').limit(limit).offset(offset).execute(),
      countQuery.executeTakeFirst(),
    ]);

    return { records, total: Number(countResult?.count ?? 0) };
  }
}
