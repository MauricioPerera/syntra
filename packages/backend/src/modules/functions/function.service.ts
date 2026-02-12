import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { env } from '../../env.js';

export class FunctionService {
  private static instance: FunctionService;

  static getInstance(): FunctionService {
    if (!FunctionService.instance) {
      FunctionService.instance = new FunctionService();
    }
    return FunctionService.instance;
  }

  private get runtimeUrl(): string {
    return env.DENO_RUNTIME_URL;
  }

  // ── List Functions ──

  async listFunctions(options: { limit?: number; offset?: number; status?: string } = {}) {
    const limit = Math.min(options.limit ?? 50, 200);
    const offset = options.offset ?? 0;

    let query = db.selectFrom('functions.definitions').selectAll();

    if (options.status) {
      query = query.where('status', '=', options.status);
    }

    const [functions, countResult] = await Promise.all([
      query.orderBy('created_at', 'desc').limit(limit).offset(offset).execute(),
      db
        .selectFrom('functions.definitions')
        .select(db.fn.count('id').as('count'))
        .executeTakeFirst(),
    ]);

    return { functions, total: Number(countResult?.count ?? 0) };
  }

  // ── Get Function ──

  async getFunction(id: string) {
    const fn = await db
      .selectFrom('functions.definitions')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!fn) {
      throw new AppError('Function not found', 404, ERROR_CODES.FUNCTION_NOT_FOUND);
    }

    return fn;
  }

  // ── Get Function by Slug ──

  async getFunctionBySlug(slug: string) {
    const fn = await db
      .selectFrom('functions.definitions')
      .selectAll()
      .where('slug', '=', slug)
      .executeTakeFirst();

    if (!fn) {
      throw new AppError(`Function '${slug}' not found`, 404, ERROR_CODES.FUNCTION_NOT_FOUND);
    }

    return fn;
  }

  // ── Create Function ──

  async createFunction(data: { name: string; slug: string; code: string; description?: string }) {
    const existing = await db
      .selectFrom('functions.definitions')
      .select('id')
      .where('slug', '=', data.slug)
      .executeTakeFirst();

    if (existing) {
      throw new AppError(
        `Function with slug '${data.slug}' already exists`,
        409,
        ERROR_CODES.FUNCTION_ALREADY_EXISTS,
      );
    }

    return db
      .insertInto('functions.definitions')
      .values({
        name: data.name,
        slug: data.slug,
        code: data.code,
        description: data.description ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  // ── Update Function ──

  async updateFunction(
    id: string,
    data: Partial<{ name: string; slug: string; code: string; description: string | null; status: string }>,
  ) {
    await this.getFunction(id);

    // If slug is being updated, check uniqueness
    if (data.slug) {
      const existing = await db
        .selectFrom('functions.definitions')
        .select('id')
        .where('slug', '=', data.slug)
        .where('id', '!=', id)
        .executeTakeFirst();

      if (existing) {
        throw new AppError(
          `Function with slug '${data.slug}' already exists`,
          409,
          ERROR_CODES.FUNCTION_ALREADY_EXISTS,
        );
      }
    }

    return db
      .updateTable('functions.definitions')
      .set({ ...data, updated_at: new Date() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  // ── Delete Function ──

  async deleteFunction(id: string) {
    await this.getFunction(id);
    await db.deleteFrom('functions.definitions').where('id', '=', id).execute();
  }

  // ── Deploy Function ──

  async deployFunction(id: string) {
    const fn = await this.getFunction(id);

    // Create a deployment record with 'building' status
    const deployment = await db
      .insertInto('functions.deployments')
      .values({
        function_id: fn.id,
        status: 'building',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    try {
      const response = await fetch(`${this.runtimeUrl}/deploy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          function_id: fn.id,
          slug: fn.slug,
          code: fn.code,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        // Update deployment as failed
        await db
          .updateTable('functions.deployments')
          .set({
            status: 'failed',
            build_logs: errorBody,
          })
          .where('id', '=', deployment.id)
          .execute();

        throw new AppError(
          `Deployment failed: ${errorBody}`,
          502,
          ERROR_CODES.FUNCTION_EXECUTION_ERROR,
        );
      }

      const result = await response.json() as { deployment_id?: string; logs?: string };

      // Update deployment as active
      const updated = await db
        .updateTable('functions.deployments')
        .set({
          status: 'active',
          provider_deployment_id: result.deployment_id ?? null,
          build_logs: result.logs ?? null,
        })
        .where('id', '=', deployment.id)
        .returningAll()
        .executeTakeFirstOrThrow();

      // Mark the function as active
      await db
        .updateTable('functions.definitions')
        .set({ status: 'active', updated_at: new Date() })
        .where('id', '=', fn.id)
        .execute();

      return updated;
    } catch (err) {
      if (err instanceof AppError) throw err;

      // Network / timeout error
      await db
        .updateTable('functions.deployments')
        .set({
          status: 'failed',
          build_logs: err instanceof Error ? err.message : 'Unknown deployment error',
        })
        .where('id', '=', deployment.id)
        .execute();

      throw new AppError(
        'Failed to reach Deno runtime for deployment',
        502,
        ERROR_CODES.FUNCTION_EXECUTION_ERROR,
      );
    }
  }

  // ── Invoke Function ──

  async invokeFunction(slug: string, body: unknown, headers?: Record<string, string>) {
    // Verify the function exists and is active
    const fn = await this.getFunctionBySlug(slug);

    if (fn.status !== 'active') {
      throw new AppError(
        `Function '${slug}' is not deployed. Current status: ${fn.status}`,
        400,
        ERROR_CODES.FUNCTION_EXECUTION_ERROR,
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    try {
      const response = await fetch(`${this.runtimeUrl}/${slug}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const contentType = response.headers.get('Content-Type') ?? 'application/json';
      const responseBody = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

      return {
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body: responseBody,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new AppError(
          `Function '${slug}' timed out after 30 seconds`,
          504,
          ERROR_CODES.FUNCTION_TIMEOUT,
        );
      }

      throw new AppError(
        `Failed to invoke function '${slug}': ${err instanceof Error ? err.message : 'Unknown error'}`,
        502,
        ERROR_CODES.FUNCTION_EXECUTION_ERROR,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  // ── List Deployments for a Function ──

  async listDeployments(functionId: string) {
    await this.getFunction(functionId);

    return db
      .selectFrom('functions.deployments')
      .selectAll()
      .where('function_id', '=', functionId)
      .orderBy('created_at', 'desc')
      .execute();
  }
}
