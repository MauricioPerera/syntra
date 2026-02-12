import { db } from '../../db/client.js';

export class AiUsageService {
  private static instance: AiUsageService;

  static getInstance(): AiUsageService {
    if (!AiUsageService.instance) {
      AiUsageService.instance = new AiUsageService();
    }
    return AiUsageService.instance;
  }

  async recordUsage(data: {
    config_id: string;
    user_id?: string;
    model_id: string;
    input_tokens?: number;
    output_tokens?: number;
    image_count?: number;
  }) {
    return db.insertInto('ai.usage')
      .values({
        config_id: data.config_id,
        user_id: data.user_id ?? null,
        model_id: data.model_id,
        input_tokens: data.input_tokens ?? 0,
        output_tokens: data.output_tokens ?? 0,
        image_count: data.image_count ?? 0,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async getUsageStats(options?: { config_id?: string; user_id?: string }) {
    let query = db.selectFrom('ai.usage')
      .select([
        db.fn.count('id').as('total_requests'),
        db.fn.sum('input_tokens').as('total_input_tokens'),
        db.fn.sum('output_tokens').as('total_output_tokens'),
        db.fn.sum('image_count').as('total_images'),
      ]);

    if (options?.config_id) query = query.where('config_id', '=', options.config_id);
    if (options?.user_id) query = query.where('user_id', '=', options.user_id);

    const result = await query.executeTakeFirst();

    return {
      total_requests: Number(result?.total_requests ?? 0),
      total_input_tokens: Number(result?.total_input_tokens ?? 0),
      total_output_tokens: Number(result?.total_output_tokens ?? 0),
      total_images: Number(result?.total_images ?? 0),
    };
  }

  async listUsage(options: { limit?: number; offset?: number; config_id?: string } = {}) {
    const limit = Math.min(options.limit ?? 50, 1000);
    const offset = options.offset ?? 0;

    let query = db.selectFrom('ai.usage').selectAll();
    if (options.config_id) query = query.where('config_id', '=', options.config_id);

    const [records, countResult] = await Promise.all([
      query.orderBy('created_at', 'desc').limit(limit).offset(offset).execute(),
      db.selectFrom('ai.usage').select(db.fn.count('id').as('count')).executeTakeFirst(),
    ]);

    return { records, total: Number(countResult?.count ?? 0) };
  }
}
