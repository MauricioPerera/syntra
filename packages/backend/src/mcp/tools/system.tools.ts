import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { DeploymentService } from '../../modules/deployments/deployment.service.js';
import { MetadataService } from '../../modules/metadata/metadata.service.js';
import { LogService } from '../../modules/logs/log.service.js';
import { EmailService } from '../../modules/email/email.service.js';

export function registerSystemTools(server: McpServer) {
  const deploymentService = DeploymentService.getInstance();
  const metadataService = MetadataService.getInstance();
  const logService = LogService.getInstance();
  const emailService = EmailService.getInstance();

  // ── Deployments ──

  server.tool(
    'system_list_deployments',
    'List system deployments with pagination',
    {
      limit: z.number().optional().describe('Max results'),
      offset: z.number().optional().describe('Offset for pagination'),
      status: z.string().optional().describe('Filter by status'),
    },
    (args) => withUsageTracking('system_list_deployments', async () => {
      const result = await deploymentService.list(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'system_get_deployment',
    'Get deployment details by ID',
    {
      deployment_id: z.string().describe('Deployment UUID'),
    },
    (args) => withUsageTracking('system_get_deployment', async () => {
      const result = await deploymentService.getById(args.deployment_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'system_create_deployment',
    'Create a deployment record',
    {
      status: z.string().describe('Deployment status (pending, building, deploying, active, failed)'),
      provider: z.string().describe('Deployment provider (vercel, cloudflare, etc.)'),
      provider_deployment_id: z.string().optional().describe('Provider deployment ID'),
      url: z.string().optional().describe('Deployment URL'),
      meta: z.record(z.string(), z.unknown()).optional().describe('Additional metadata'),
      error_message: z.string().optional().describe('Error message if failed'),
    },
    (args) => withUsageTracking('system_create_deployment', async () => {
      const result = await deploymentService.create(args as any);
      return toolResult(result);
    }),
  );

  server.tool(
    'system_update_deployment',
    'Update a deployment status or metadata',
    {
      deployment_id: z.string().describe('Deployment UUID'),
      status: z.string().optional().describe('New status'),
      provider_deployment_id: z.string().optional().describe('Provider deployment ID'),
      url: z.string().optional().describe('Deployment URL'),
      meta: z.record(z.string(), z.unknown()).optional().describe('Additional metadata'),
      error_message: z.string().optional().describe('Error message'),
    },
    (args) => withUsageTracking('system_update_deployment', async () => {
      const { deployment_id, ...updates } = args;
      const filtered: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(updates)) {
        if (v !== undefined) filtered[k] = v;
      }
      const result = await deploymentService.updateStatus(deployment_id, filtered);
      return toolResult(result);
    }),
  );

  server.tool(
    'system_delete_deployment',
    'Delete a deployment record',
    {
      deployment_id: z.string().describe('Deployment UUID'),
    },
    (args) => withUsageTracking('system_delete_deployment', async () => {
      await deploymentService.delete(args.deployment_id);
      return toolResult({ success: true });
    }),
  );

  // ── Metadata ──

  server.tool(
    'system_get_metadata',
    'Get system metadata: version, uptime, database status, active modules',
    {},
    () => withUsageTracking('system_get_metadata', async () => {
      const result = await metadataService.getSystemMetadata();
      return toolResult(result);
    }),
  );

  server.tool(
    'system_list_modules',
    'List all backend modules and their status',
    {},
    () => withUsageTracking('system_list_modules', async () => {
      const result = metadataService.getModules();
      return toolResult(result);
    }),
  );

  // ── Audit Logs ──

  server.tool(
    'system_list_audit_logs',
    'List audit log entries with optional filters',
    {
      limit: z.number().optional().describe('Max results'),
      offset: z.number().optional().describe('Offset for pagination'),
      module: z.string().optional().describe('Filter by module name'),
      action: z.string().optional().describe('Filter by action'),
      actor: z.string().optional().describe('Filter by actor'),
    },
    (args) => withUsageTracking('system_list_audit_logs', async () => {
      const result = await logService.listAuditLogs(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'system_create_audit_log',
    'Create an audit log entry',
    {
      actor: z.string().describe('Who performed the action'),
      action: z.string().describe('What was done'),
      module: z.string().describe('Which module (auth, database, storage, etc.)'),
      details: z.record(z.string(), z.unknown()).optional().describe('Additional details'),
      ip_address: z.string().optional().describe('IP address'),
    },
    (args) => withUsageTracking('system_create_audit_log', async () => {
      const result = await logService.createAuditLog(args as any);
      return toolResult(result);
    }),
  );

  server.tool(
    'system_get_log_stats',
    'Get audit log statistics grouped by module',
    {},
    () => withUsageTracking('system_get_log_stats', async () => {
      const result = await logService.getLogStats();
      return toolResult(result);
    }),
  );

  // ── Email ──

  server.tool(
    'system_send_email',
    'Send an email via the configured email provider',
    {
      to: z.union([z.string(), z.array(z.string())]).describe('Recipient email(s)'),
      subject: z.string().describe('Email subject'),
      html: z.string().describe('HTML email body'),
      text: z.string().optional().describe('Plain text email body'),
    },
    (args) => withUsageTracking('system_send_email', async () => {
      const result = await emailService.sendEmail(args as any);
      return toolResult(result);
    }),
  );
}
