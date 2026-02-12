import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

export class RealtimeChannelService {
  private static instance: RealtimeChannelService;

  static getInstance(): RealtimeChannelService {
    if (!RealtimeChannelService.instance) {
      RealtimeChannelService.instance = new RealtimeChannelService();
    }
    return RealtimeChannelService.instance;
  }

  async listChannels() {
    return db
      .selectFrom('realtime.channels')
      .selectAll()
      .orderBy('created_at', 'desc')
      .execute();
  }

  async getChannel(id: string) {
    const channel = await db
      .selectFrom('realtime.channels')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!channel) {
      throw new AppError('Channel not found', 404, ERROR_CODES.REALTIME_CHANNEL_NOT_FOUND);
    }
    return channel;
  }

  async createChannel(data: {
    pattern: string;
    description?: string;
    webhook_urls?: string[];
    enabled?: boolean;
  }) {
    return db
      .insertInto('realtime.channels')
      .values({
        pattern: data.pattern,
        description: data.description ?? null,
        webhook_urls: data.webhook_urls ?? null,
        enabled: data.enabled ?? true,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async updateChannel(id: string, data: Partial<{
    pattern: string;
    description: string | null;
    webhook_urls: string[] | null;
    enabled: boolean;
  }>) {
    const channel = await this.getChannel(id);
    return db
      .updateTable('realtime.channels')
      .set(data)
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async deleteChannel(id: string) {
    await this.getChannel(id);
    await db.deleteFrom('realtime.channels').where('id', '=', id).execute();
  }
}
