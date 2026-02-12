import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { UsageService } from '../../modules/usage/usage.service.js';

export function registerUsageTools(server: McpServer) {
  const usageService = UsageService.getInstance();

  server.tool(
    'usage_get_stats',
    'Get aggregated MCP tool usage statistics grouped by tool name',
    {},
    () => withUsageTracking('usage_get_stats', async () => {
      const result = await usageService.getUsageStats();
      return toolResult(result);
    }),
  );

  server.tool(
    'usage_list_records',
    'List individual MCP tool usage records with pagination',
    {
      limit: z.number().optional().describe('Max results (default 50)'),
      offset: z.number().optional().describe('Offset for pagination'),
      tool_name: z.string().optional().describe('Filter by tool name'),
    },
    (args) => withUsageTracking('usage_list_records', async () => {
      const result = await usageService.listUsage(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'usage_record',
    'Manually record a tool usage event',
    {
      tool_name: z.string().describe('Tool name'),
      success: z.boolean().describe('Whether the call succeeded'),
    },
    (args) => withUsageTracking('usage_record', async () => {
      const result = await usageService.recordToolUsage(args.tool_name, args.success);
      return toolResult(result);
    }),
  );
}
