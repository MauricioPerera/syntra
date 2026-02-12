import { db } from '../../db/client.js';

export class RealtimeMessageService {
  private static instance: RealtimeMessageService;

  static getInstance(): RealtimeMessageService {
    if (!RealtimeMessageService.instance) {
      RealtimeMessageService.instance = new RealtimeMessageService();
    }
    return RealtimeMessageService.instance;
  }

  async listMessages(channelId: string, options: { limit?: number; offset?: number } = {}) {
    const limit = Math.min(options.limit ?? 50, 1000);
    const offset = options.offset ?? 0;

    const [messages, countResult] = await Promise.all([
      db.selectFrom('realtime.messages')
        .selectAll()
        .where('channel_id', '=', channelId)
        .orderBy('created_at', 'desc')
        .limit(limit)
        .offset(offset)
        .execute(),
      db.selectFrom('realtime.messages')
        .select(db.fn.count('id').as('count'))
        .where('channel_id', '=', channelId)
        .executeTakeFirst(),
    ]);

    return { messages, total: Number(countResult?.count ?? 0) };
  }

  async recordMessage(data: {
    channel_id: string;
    event_name: string;
    payload: Record<string, unknown>;
    sender_id?: string;
    ws_audience: number;
    wh_delivered: number;
    wh_failed: number;
  }) {
    return db
      .insertInto('realtime.messages')
      .values({
        channel_id: data.channel_id,
        event_name: data.event_name,
        payload: data.payload,
        sender_id: data.sender_id ?? null,
        ws_audience: data.ws_audience,
        wh_delivered: data.wh_delivered,
        wh_failed: data.wh_failed,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async getStats(channelId: string) {
    const result = await db
      .selectFrom('realtime.messages')
      .select([
        db.fn.count('id').as('total_messages'),
        db.fn.sum('ws_audience').as('total_ws_audience'),
        db.fn.sum('wh_delivered').as('total_wh_delivered'),
        db.fn.sum('wh_failed').as('total_wh_failed'),
      ])
      .where('channel_id', '=', channelId)
      .executeTakeFirst();

    return {
      total_messages: Number(result?.total_messages ?? 0),
      total_ws_audience: Number(result?.total_ws_audience ?? 0),
      total_wh_delivered: Number(result?.total_wh_delivered ?? 0),
      total_wh_failed: Number(result?.total_wh_failed ?? 0),
    };
  }
}
