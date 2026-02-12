import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

export class AiConfigService {
  private static instance: AiConfigService;

  static getInstance(): AiConfigService {
    if (!AiConfigService.instance) {
      AiConfigService.instance = new AiConfigService();
    }
    return AiConfigService.instance;
  }

  async listConfigs() {
    return db.selectFrom('ai.configs').selectAll().orderBy('created_at', 'desc').execute();
  }

  async getConfig(id: string) {
    const config = await db.selectFrom('ai.configs').selectAll().where('id', '=', id).executeTakeFirst();
    if (!config) throw new AppError('AI config not found', 404, ERROR_CODES.AI_CONFIG_NOT_FOUND);
    return config;
  }

  async getConfigByModality(inputModality: string, outputModality: string) {
    return db.selectFrom('ai.configs')
      .selectAll()
      .where('input_modality', '=', inputModality)
      .where('output_modality', '=', outputModality)
      .executeTakeFirst();
  }

  async createConfig(data: {
    input_modality: string;
    output_modality: string;
    provider: string;
    model_id: string;
    system_prompt?: string;
  }) {
    return db.insertInto('ai.configs')
      .values({
        input_modality: data.input_modality,
        output_modality: data.output_modality,
        provider: data.provider,
        model_id: data.model_id,
        system_prompt: data.system_prompt ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async updateConfig(id: string, data: Partial<{
    input_modality: string;
    output_modality: string;
    provider: string;
    model_id: string;
    system_prompt: string | null;
  }>) {
    await this.getConfig(id);
    return db.updateTable('ai.configs').set(data).where('id', '=', id).returningAll().executeTakeFirstOrThrow();
  }

  async deleteConfig(id: string) {
    await this.getConfig(id);
    await db.deleteFrom('ai.configs').where('id', '=', id).execute();
  }
}
