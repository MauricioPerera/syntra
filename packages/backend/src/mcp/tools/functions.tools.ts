import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { FunctionService } from '../../modules/functions/function.service.js';

export function registerFunctionsTools(server: McpServer) {
  const functionService = FunctionService.getInstance();

  server.tool(
    'functions_list',
    'List all edge functions with pagination',
    {
      limit: z.number().optional().describe('Max results'),
      offset: z.number().optional().describe('Offset for pagination'),
      status: z.string().optional().describe('Filter by status'),
    },
    (args) => withUsageTracking('functions_list', async () => {
      const result = await functionService.listFunctions(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'functions_get',
    'Get a function by ID',
    {
      function_id: z.string().describe('Function UUID'),
    },
    (args) => withUsageTracking('functions_get', async () => {
      const result = await functionService.getFunction(args.function_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'functions_get_by_slug',
    'Get a function by its slug',
    {
      slug: z.string().describe('Function slug'),
    },
    (args) => withUsageTracking('functions_get_by_slug', async () => {
      const result = await functionService.getFunctionBySlug(args.slug);
      return toolResult(result);
    }),
  );

  server.tool(
    'functions_create',
    'Create a new edge function',
    {
      name: z.string().describe('Function name'),
      slug: z.string().describe('URL slug (lowercase, hyphens)'),
      code: z.string().describe('Function source code (TypeScript/JavaScript)'),
      description: z.string().optional().describe('Function description'),
    },
    (args) => withUsageTracking('functions_create', async () => {
      const result = await functionService.createFunction(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'functions_update',
    'Update an existing function',
    {
      function_id: z.string().describe('Function UUID'),
      name: z.string().optional().describe('Function name'),
      slug: z.string().optional().describe('URL slug'),
      code: z.string().optional().describe('Function source code'),
      description: z.string().optional().describe('Function description'),
      status: z.string().optional().describe('Function status'),
    },
    (args) => withUsageTracking('functions_update', async () => {
      const { function_id, ...updates } = args;
      const filtered: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(updates)) {
        if (v !== undefined) filtered[k] = v;
      }
      const result = await functionService.updateFunction(function_id, filtered);
      return toolResult(result);
    }),
  );

  server.tool(
    'functions_delete',
    'Delete a function',
    {
      function_id: z.string().describe('Function UUID'),
    },
    (args) => withUsageTracking('functions_delete', async () => {
      await functionService.deleteFunction(args.function_id);
      return toolResult({ success: true });
    }),
  );

  server.tool(
    'functions_deploy',
    'Deploy a function to the edge runtime',
    {
      function_id: z.string().describe('Function UUID'),
    },
    (args) => withUsageTracking('functions_deploy', async () => {
      const result = await functionService.deployFunction(args.function_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'functions_invoke',
    'Invoke a function by slug',
    {
      slug: z.string().describe('Function slug'),
      body: z.unknown().optional().describe('Request body'),
      headers: z.record(z.string(), z.string()).optional().describe('Custom headers'),
    },
    (args) => withUsageTracking('functions_invoke', async () => {
      const result = await functionService.invokeFunction(
        args.slug,
        args.body,
        args.headers,
      );
      return toolResult(result);
    }),
  );

  server.tool(
    'functions_list_deployments',
    'List deployment history for a function',
    {
      function_id: z.string().describe('Function UUID'),
    },
    (args) => withUsageTracking('functions_list_deployments', async () => {
      const result = await functionService.listDeployments(args.function_id);
      return toolResult(result);
    }),
  );
}
