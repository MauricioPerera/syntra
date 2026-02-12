import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

export class ScheduleService {
  private static instance: ScheduleService;

  static getInstance(): ScheduleService {
    if (!ScheduleService.instance) {
      ScheduleService.instance = new ScheduleService();
    }
    return ScheduleService.instance;
  }

  /**
   * List all scheduled jobs.
   */
  async listJobs() {
    return db
      .selectFrom('schedules.jobs')
      .selectAll()
      .orderBy('created_at', 'desc')
      .execute();
  }

  /**
   * Get a single job by ID.
   */
  async getJob(id: string) {
    const job = await db
      .selectFrom('schedules.jobs')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!job) {
      throw new AppError('Scheduled job not found', 404, ERROR_CODES.SCHEDULE_NOT_FOUND);
    }

    return job;
  }

  /**
   * Create a new scheduled job.
   */
  async createJob(data: {
    name: string;
    cron_schedule: string;
    function_url: string;
    http_method: string;
    headers_encrypted?: string | null;
    body?: Record<string, unknown> | null;
    is_active?: boolean;
  }) {
    return db
      .insertInto('schedules.jobs')
      .values({
        name: data.name,
        cron_schedule: data.cron_schedule,
        function_url: data.function_url,
        http_method: data.http_method,
        headers_encrypted: data.headers_encrypted ?? null,
        body: data.body ?? null,
        is_active: data.is_active ?? true,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * Update an existing scheduled job.
   */
  async updateJob(
    id: string,
    data: Partial<{
      name: string;
      cron_schedule: string;
      function_url: string;
      http_method: string;
      headers_encrypted: string | null;
      body: Record<string, unknown> | null;
      is_active: boolean;
      cron_job_id: number | null;
    }>,
  ) {
    // Ensure the job exists
    await this.getJob(id);

    return db
      .updateTable('schedules.jobs')
      .set({ ...data, updated_at: new Date() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * Delete a scheduled job and its logs.
   */
  async deleteJob(id: string) {
    // Ensure the job exists
    await this.getJob(id);

    // Remove associated logs first
    await db
      .deleteFrom('schedules.job_logs')
      .where('job_id', '=', id)
      .execute();

    await db
      .deleteFrom('schedules.jobs')
      .where('id', '=', id)
      .execute();
  }

  /**
   * Toggle the is_active flag on a job.
   */
  async toggleActive(id: string, isActive: boolean) {
    // Ensure the job exists
    await this.getJob(id);

    return db
      .updateTable('schedules.jobs')
      .set({ is_active: isActive, updated_at: new Date() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * List execution logs for a given job (paginated).
   */
  async listJobLogs(jobId: string, options: { limit?: number; offset?: number } = {}) {
    const limit = Math.min(options.limit ?? 50, 500);
    const offset = options.offset ?? 0;

    // Ensure the job exists
    await this.getJob(jobId);

    const [logs, countResult] = await Promise.all([
      db
        .selectFrom('schedules.job_logs')
        .selectAll()
        .where('job_id', '=', jobId)
        .orderBy('created_at', 'desc')
        .limit(limit)
        .offset(offset)
        .execute(),
      db
        .selectFrom('schedules.job_logs')
        .select(db.fn.count('id').as('count'))
        .where('job_id', '=', jobId)
        .executeTakeFirst(),
    ]);

    return { logs, total: Number(countResult?.count ?? 0) };
  }
}
