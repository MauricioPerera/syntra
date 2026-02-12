import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

export class DeploymentService {
  private static instance: DeploymentService;

  static getInstance(): DeploymentService {
    if (!DeploymentService.instance) {
      DeploymentService.instance = new DeploymentService();
    }
    return DeploymentService.instance;
  }

  /**
   * List deployments with pagination.
   */
  async list(options: { limit?: number; offset?: number; status?: string } = {}) {
    const limit = Math.min(options.limit ?? 50, 1000);
    const offset = options.offset ?? 0;

    let query = db.selectFrom('system.deployments').selectAll();
    let countQuery = db.selectFrom('system.deployments').select(db.fn.count('id').as('count'));

    if (options.status) {
      query = query.where('status', '=', options.status);
      countQuery = countQuery.where('status', '=', options.status);
    }

    const [records, countResult] = await Promise.all([
      query.orderBy('created_at', 'desc').limit(limit).offset(offset).execute(),
      countQuery.executeTakeFirst(),
    ]);

    return { records, total: Number(countResult?.count ?? 0) };
  }

  /**
   * Get a deployment by ID.
   */
  async getById(id: string) {
    const deployment = await db
      .selectFrom('system.deployments')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!deployment) {
      throw new AppError('Deployment not found', 404, ERROR_CODES.DEPLOYMENT_NOT_FOUND);
    }

    return deployment;
  }

  /**
   * Create a new deployment record.
   */
  async create(data: {
    status: string;
    provider: string;
    provider_deployment_id?: string;
    url?: string;
    meta?: Record<string, unknown>;
    error_message?: string;
  }) {
    return db
      .insertInto('system.deployments')
      .values({
        status: data.status,
        provider: data.provider,
        provider_deployment_id: data.provider_deployment_id ?? null,
        url: data.url ?? null,
        meta: data.meta ?? null,
        error_message: data.error_message ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * Update a deployment's status and optional fields.
   */
  async updateStatus(
    id: string,
    data: {
      status?: string;
      provider_deployment_id?: string;
      url?: string;
      meta?: Record<string, unknown>;
      error_message?: string;
    },
  ) {
    // Verify deployment exists
    await this.getById(id);

    const updateData: Record<string, unknown> = { updated_at: new Date() };
    if (data.status !== undefined) updateData.status = data.status;
    if (data.provider_deployment_id !== undefined) updateData.provider_deployment_id = data.provider_deployment_id;
    if (data.url !== undefined) updateData.url = data.url;
    if (data.meta !== undefined) updateData.meta = data.meta;
    if (data.error_message !== undefined) updateData.error_message = data.error_message;

    return db
      .updateTable('system.deployments')
      .set(updateData)
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * Delete a deployment by ID.
   */
  async delete(id: string) {
    // Verify deployment exists
    await this.getById(id);

    await db.deleteFrom('system.deployments').where('id', '=', id).execute();
  }
}
