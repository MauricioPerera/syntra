import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { ScheduleService } from '../../modules/schedules/schedule.service.js';

export function registerSchedulesTools(server: McpServer) {
  const scheduleService = ScheduleService.getInstance();

  server.tool(
    'schedules_list_jobs',
    'List all scheduled jobs',
    {},
    () => withUsageTracking('schedules_list_jobs', async () => {
      const result = await scheduleService.listJobs();
      return toolResult(result);
    }),
  );

  server.tool(
    'schedules_get_job',
    'Get a scheduled job by ID',
    {
      job_id: z.string().describe('Job UUID'),
    },
    (args) => withUsageTracking('schedules_get_job', async () => {
      const result = await scheduleService.getJob(args.job_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'schedules_create_job',
    'Create a new scheduled job',
    {
      name: z.string().describe('Job name'),
      cron_schedule: z.string().describe('Cron expression (e.g. "0 * * * *" for hourly)'),
      function_url: z.string().describe('URL to call on schedule'),
      http_method: z.string().optional().describe('HTTP method (default GET)'),
      body: z.record(z.string(), z.unknown()).optional().describe('Request body (for POST/PUT)'),
      is_active: z.boolean().optional().describe('Activate immediately (default true)'),
    },
    (args) => withUsageTracking('schedules_create_job', async () => {
      const result = await scheduleService.createJob(args as any);
      return toolResult(result);
    }),
  );

  server.tool(
    'schedules_update_job',
    'Update a scheduled job',
    {
      job_id: z.string().describe('Job UUID'),
      name: z.string().optional().describe('Job name'),
      cron_schedule: z.string().optional().describe('Cron expression'),
      function_url: z.string().optional().describe('URL to call'),
      http_method: z.string().optional().describe('HTTP method'),
      body: z.record(z.string(), z.unknown()).optional().describe('Request body'),
      is_active: z.boolean().optional().describe('Active state'),
    },
    (args) => withUsageTracking('schedules_update_job', async () => {
      const { job_id, ...updates } = args;
      const filtered: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(updates)) {
        if (v !== undefined) filtered[k] = v;
      }
      const result = await scheduleService.updateJob(job_id, filtered);
      return toolResult(result);
    }),
  );

  server.tool(
    'schedules_delete_job',
    'Delete a scheduled job',
    {
      job_id: z.string().describe('Job UUID'),
    },
    (args) => withUsageTracking('schedules_delete_job', async () => {
      await scheduleService.deleteJob(args.job_id);
      return toolResult({ success: true });
    }),
  );

  server.tool(
    'schedules_toggle_active',
    'Enable or disable a scheduled job',
    {
      job_id: z.string().describe('Job UUID'),
      is_active: z.boolean().describe('true to enable, false to disable'),
    },
    (args) => withUsageTracking('schedules_toggle_active', async () => {
      const result = await scheduleService.toggleActive(args.job_id, args.is_active);
      return toolResult(result);
    }),
  );

  server.tool(
    'schedules_list_job_logs',
    'List execution logs for a scheduled job',
    {
      job_id: z.string().describe('Job UUID'),
      limit: z.number().optional().describe('Max results'),
      offset: z.number().optional().describe('Offset for pagination'),
    },
    (args) => withUsageTracking('schedules_list_job_logs', async () => {
      const result = await scheduleService.listJobLogs(args.job_id, {
        limit: args.limit,
        offset: args.offset,
      });
      return toolResult(result);
    }),
  );
}
