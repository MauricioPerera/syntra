import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { ScheduleService } from './schedule.service.js';

export const schedulesRoute = new Hono<AppContext>();
const scheduleService = ScheduleService.getInstance();

// GET /api/schedules — List all jobs
schedulesRoute.get('/', verifyAdmin, async (c) => {
  const jobs = await scheduleService.listJobs();
  return successResponse(c, jobs);
});

// POST /api/schedules — Create a job
schedulesRoute.post('/', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { name, cron_schedule, function_url, http_method, headers_encrypted, body: jobBody, is_active } = body;

  if (!name || !cron_schedule || !function_url || !http_method) {
    throw new AppError(
      'name, cron_schedule, function_url, and http_method are required',
      400,
      ERROR_CODES.INVALID_INPUT,
    );
  }

  const job = await scheduleService.createJob({
    name,
    cron_schedule,
    function_url,
    http_method,
    headers_encrypted,
    body: jobBody,
    is_active,
  });

  return successResponse(c, job, 201);
});

// GET /api/schedules/:jobId — Get a single job
schedulesRoute.get('/:jobId', verifyAdmin, async (c) => {
  const jobId = c.req.param('jobId');
  const job = await scheduleService.getJob(jobId);
  return successResponse(c, job);
});

// PATCH /api/schedules/:jobId — Update a job
schedulesRoute.patch('/:jobId', verifyAdmin, async (c) => {
  const jobId = c.req.param('jobId');
  const body = await c.req.json();
  const job = await scheduleService.updateJob(jobId, body);
  return successResponse(c, job);
});

// DELETE /api/schedules/:jobId — Delete a job
schedulesRoute.delete('/:jobId', verifyAdmin, async (c) => {
  const jobId = c.req.param('jobId');
  await scheduleService.deleteJob(jobId);
  return successResponse(c, { message: 'Scheduled job deleted' });
});

// POST /api/schedules/:jobId/toggle — Toggle active status
schedulesRoute.post('/:jobId/toggle', verifyAdmin, async (c) => {
  const jobId = c.req.param('jobId');
  const body = await c.req.json();
  const { is_active } = body;

  if (typeof is_active !== 'boolean') {
    throw new AppError('is_active (boolean) is required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const job = await scheduleService.toggleActive(jobId, is_active);
  return successResponse(c, job);
});

// GET /api/schedules/:jobId/logs — List logs for a job (paginated)
schedulesRoute.get('/:jobId/logs', verifyAdmin, async (c) => {
  const jobId = c.req.param('jobId');
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);

  const { logs, total } = await scheduleService.listJobLogs(jobId, { limit, offset });
  return paginatedResponse(c, logs, { limit, offset, total });
});
